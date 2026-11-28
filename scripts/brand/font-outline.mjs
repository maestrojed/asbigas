/**
 * Minimal TrueType reader: turns text into SVG path data, so logo files carry outlined
 * lettering and render identically without Anton installed. Handles what Anton uses:
 * cmap format 4, simple and composite glyf outlines, hmtx advances. No kerning (the
 * logo strings are short, all caps, and Anton's spacing is even without it).
 */

export function parseFont(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const tables = {};
  for (let i = 0; i < dv.getUint16(4); i++) {
    const o = 12 + i * 16;
    const tag = String.fromCharCode(...buf.subarray(o, o + 4));
    tables[tag] = dv.getUint32(o + 8);
  }
  const { head, hhea, hmtx, cmap, loca, glyf } = tables;
  const unitsPerEm = dv.getUint16(head + 18);
  const longLoca = dv.getInt16(head + 50) === 1;
  const numHMetrics = dv.getUint16(hhea + 34);

  // cmap: the Windows Unicode BMP subtable (format 4).
  let sub = null;
  for (let i = 0; i < dv.getUint16(cmap + 2); i++) {
    const r = cmap + 4 + i * 8;
    const off = cmap + dv.getUint32(r + 4);
    if (dv.getUint16(off) === 4 && (dv.getUint16(r) === 3 || dv.getUint16(r) === 0)) sub = off;
  }
  if (sub === null) throw new Error("font has no format-4 cmap");
  const segX2 = dv.getUint16(sub + 6);
  const ends = sub + 14;
  const starts = ends + segX2 + 2;
  const deltas = starts + segX2;
  const ranges = deltas + segX2;

  const glyphId = (code) => {
    for (let i = 0; i < segX2; i += 2) {
      if (code > dv.getUint16(ends + i)) continue;
      const start = dv.getUint16(starts + i);
      if (code < start) return 0;
      const delta = dv.getInt16(deltas + i);
      const ro = dv.getUint16(ranges + i);
      if (ro === 0) return (code + delta) & 0xffff;
      const g = dv.getUint16(ranges + i + ro + (code - start) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const advance = (g) => dv.getUint16(hmtx + 4 * Math.min(g, numHMetrics - 1));
  const locaAt = (g) => (longLoca ? dv.getUint32(loca + g * 4) : dv.getUint16(loca + g * 2) * 2);

  function contours(g) {
    const s = glyf + locaAt(g);
    if (s === glyf + locaAt(g + 1)) return []; // empty glyph (space)
    const nc = dv.getInt16(s);
    if (nc < 0) {
      // Composite: stitch component outlines, applying their x/y offsets.
      const out = [];
      let p = s + 10;
      let more = true;
      while (more) {
        const flags = dv.getUint16(p);
        const comp = dv.getUint16(p + 2);
        p += 4;
        let dx, dy;
        if (flags & 1) { dx = dv.getInt16(p); dy = dv.getInt16(p + 2); p += 4; }
        else { dx = dv.getInt8(p); dy = dv.getInt8(p + 1); p += 2; }
        if (flags & 0x8) p += 2;
        else if (flags & 0x40) p += 4;
        else if (flags & 0x80) p += 8;
        for (const c of contours(comp)) out.push(c.map((pt) => ({ ...pt, x: pt.x + dx, y: pt.y + dy })));
        more = !!(flags & 0x20);
      }
      return out;
    }
    let p = s + 10;
    const endPts = [];
    for (let i = 0; i < nc; i++, p += 2) endPts.push(dv.getUint16(p));
    const n = endPts[nc - 1] + 1;
    p += 2 + dv.getUint16(p); // skip instructions
    const flags = [];
    while (flags.length < n) {
      const f = buf[p++];
      flags.push(f);
      if (f & 8) for (let r = buf[p++]; r > 0; r--) flags.push(f);
    }
    const read = (shortBit, sameBit) => {
      const out = [];
      let v = 0;
      for (const f of flags) {
        if (f & shortBit) { const d = buf[p++]; v += f & sameBit ? d : -d; }
        else if (!(f & sameBit)) { v += dv.getInt16(p); p += 2; }
        out.push(v);
      }
      return out;
    };
    const xs = read(2, 16);
    const ys = read(4, 32);
    const out = [];
    let start = 0;
    for (const end of endPts) {
      const c = [];
      for (let i = start; i <= end; i++) c.push({ x: xs[i], y: ys[i], on: !!(flags[i] & 1) });
      out.push(c);
      start = end + 1;
    }
    return out;
  }

  return { unitsPerEm, glyphId, advance, contours };
}

/** One TrueType contour (quadratic, implied on-curve midpoints) as SVG path data. */
function contourPath(c, tx) {
  let pts;
  const first = c.findIndex((p) => p.on);
  if (first < 0) {
    const mid = { x: (c[0].x + c[1].x) / 2, y: (c[0].y + c[1].y) / 2, on: true };
    pts = [mid, ...c.slice(1), c[0]];
  } else {
    pts = [...c.slice(first), ...c.slice(0, first)];
  }
  const n = pts.length;
  let d = `M${tx(pts[0])}`;
  for (let i = 1; i <= n; i++) {
    const cur = pts[i % n];
    if (cur.on) {
      d += `L${tx(cur)}`;
      continue;
    }
    const next = pts[(i + 1) % n];
    const end = next.on ? next : { x: (cur.x + next.x) / 2, y: (cur.y + next.y) / 2 };
    d += `Q${tx(cur)} ${tx(end)}`;
    if (next.on) i++;
  }
  return `${d}Z`;
}

/**
 * Lays out `text` as outlines. `x` is the left edge, or the centre with anchor "middle";
 * `baseline` is in SVG coordinates (y grows down). Returns path data and the set width.
 */
export function textPath(font, text, { size, x = 0, baseline, anchor = "start", tracking = 0 }) {
  const scale = size / font.unitsPerEm;
  const glyphs = [...text].map((ch) => font.glyphId(ch.codePointAt(0)));
  const width =
    glyphs.reduce((w, g) => w + font.advance(g) * scale, 0) + tracking * size * (glyphs.length - 1);
  let pen = anchor === "middle" ? x - width / 2 : x;
  let d = "";
  for (const g of glyphs) {
    const ox = pen;
    const tx = (p) => `${(ox + p.x * scale).toFixed(2)},${(baseline - p.y * scale).toFixed(2)}`;
    for (const c of font.contours(g)) d += contourPath(c, tx);
    pen += font.advance(g) * scale + tracking * size;
  }
  return { d, width };
}

/** Height of capital letters in font units, measured from the "H" outline. */
export function capHeight(font) {
  return Math.max(...font.contours(font.glyphId(72)).flat().map((p) => p.y));
}
