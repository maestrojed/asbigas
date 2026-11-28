import { capHeight, textPath } from "./font-outline.mjs";

/**
 * The AsBigAs logo family, as SVG strings with outlined lettering.
 *
 *   primary     the starburst with "AS / BIG / AS!" inside: the logo
 *   mark        the starburst with "!": the logo without the name
 *   horizontal  mark + "AS BIG AS" wordmark, for wide spaces (headers, footers)
 *
 * Each comes in four colourways: color (light backgrounds), color-dark (dark
 * backgrounds), black and white (one colour, lettering knocked out).
 */

export const COLORS = {
  taxi: "#FFD100",
  ink: "#111111",
  extra: "#E4002B",
  newsprint: "#F4F1EA",
  white: "#FFFFFF",
};

const BURST =
  "200 4 225.7 38 260.6 13.6 274.5 53.9 315.2 41.4 316 84 358.6 84.8 346.1 125.5 386.4 139.4 362 174.3 396 200 362 225.7 386.4 260.6 346.1 274.5 358.6 315.2 316 316 315.2 358.6 274.5 346.1 260.6 386.4 225.7 362 200 396 174.3 362 139.4 386.4 125.5 346.1 84.8 358.6 84 316 41.4 315.2 53.9 274.5 13.6 260.6 38 225.7 4 200 38 174.3 13.6 139.4 53.9 125.5 41.4 84.8 84 84 84.8 41.4 125.5 53.9 139.4 13.6 174.3 38";
const BURST_PATH = `M${BURST.split(" ").reduce((acc, v, i) => acc + (i % 2 ? `,${v}` : `${i ? "L" : ""}${v}`), "")}Z`;

/** The starburst always leans 8° anticlockwise: that tilt is what makes it a sticker. */
const TILT = "rotate(-8 200 200)";
const SHADOW = 10;

export const COLORWAYS = {
  color: { burst: COLORS.extra, stroke: COLORS.ink, shadow: COLORS.ink, letters: COLORS.white, word: COLORS.ink },
  "color-dark": { burst: COLORS.extra, stroke: null, shadow: COLORS.taxi, letters: COLORS.white, word: COLORS.white },
  black: { mono: COLORS.ink, word: COLORS.ink },
  white: { mono: COLORS.white, word: COLORS.white },
};

/** Lettering inside the burst, centred optically a touch above the middle. */
function burstLetters(font, kind) {
  const cap = capHeight(font) / font.unitsPerEm;
  if (kind === "mark") {
    const size = 250;
    const h = cap * size;
    return textPath(font, "!", { size, x: 200, baseline: 200 + h / 2 - 4, anchor: "middle" }).d;
  }
  const lines = [
    { text: "AS", size: 74 },
    { text: "BIG", size: 150 },
    { text: "AS!", size: 74 },
  ];
  const gap = 16;
  const total = lines.reduce((t, l) => t + cap * l.size, 0) + gap * (lines.length - 1);
  let y = 200 - total / 2 - 6;
  let d = "";
  for (const l of lines) {
    y += cap * l.size;
    d += textPath(font, l.text, { size: l.size, x: 200, baseline: y, anchor: "middle" }).d;
    y += gap;
  }
  return d;
}

/** The burst (with lettering) as SVG markup in a 0 0 410 410 box, tilted. */
function burstGroup(font, kind, cw) {
  const letters = burstLetters(font, kind);
  if (cw.mono) {
    // One colour: lettering is knocked out of the burst, so it works on any background.
    return `<g transform="${TILT}"><path d="${BURST_PATH}${letters}" fill="${cw.mono}" fill-rule="evenodd"/></g>`;
  }
  return `<g transform="${TILT}">
  <path d="${BURST_PATH}" fill="${cw.shadow}" transform="translate(${SHADOW} ${SHADOW})"/>
  <path d="${BURST_PATH}" fill="${cw.burst}"${cw.stroke ? ` stroke="${cw.stroke}" stroke-width="7" stroke-linejoin="round"` : ""}/>
  <path d="${letters}" fill="${cw.letters}"/>
</g>`;
}

const svg = (w, h, body, title) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

export function logo(font, kind, colorway) {
  const cw = COLORWAYS[colorway];
  // The tilted burst plus its shadow needs a little room beyond 0..400.
  const box = (inner) => `<g transform="translate(14 14)">${inner}</g>`;
  if (kind === "primary" || kind === "mark") {
    return svg(430, 430, box(burstGroup(font, kind, cw)), kind === "primary" ? "As Big As" : "As Big As mark");
  }
  // Horizontal: mark, then the wordmark with cap height ~46% of the burst.
  const size = 215;
  const cap = (capHeight(font) / font.unitsPerEm) * size;
  const word = textPath(font, "AS BIG AS", { size, x: 470, baseline: 215 + cap / 2, tracking: 0.01 });
  const w = Math.ceil(470 + word.width + 20);
  return svg(
    w,
    430,
    `${box(burstGroup(font, "mark", cw))}<path d="${word.d}" fill="${cw.word}"/>`,
    "As Big As",
  );
}

/**
 * An empty tilted burst with up to two lines of outlined lettering, like the result
 * stamp on the site ("28X" / "BIGGER!"). Returns markup for a 0 0 430 430 box.
 */
export function stamp(font, lines) {
  const cap = capHeight(font) / font.unitsPerEm;
  const sizes = lines.length === 1 ? [lines[0].length > 4 ? 96 : 140] : [lines[0].length > 4 ? 84 : 120, 62];
  const fit = sizes.map((s, i) => {
    const w = textPath(font, lines[i], { size: s, baseline: 0 }).width;
    return w > 250 ? (s * 250) / w : s;
  });
  const gap = 18;
  const total = fit.reduce((t, s) => t + cap * s, 0) + gap * (fit.length - 1);
  let y = 200 - total / 2 - 4;
  let d = "";
  lines.forEach((text, i) => {
    y += cap * fit[i];
    d += textPath(font, text, { size: fit[i], x: 200, baseline: y, anchor: "middle" }).d;
    y += gap;
  });
  return `<g transform="translate(14 14)"><g transform="${TILT}">
  <path d="${BURST_PATH}" fill="${COLORS.ink}" transform="translate(${SHADOW} ${SHADOW})"/>
  <path d="${BURST_PATH}" fill="${COLORS.extra}" stroke="${COLORS.ink}" stroke-width="7" stroke-linejoin="round"/>
  <path d="${d}" fill="${COLORS.white}"/>
</g></g>`;
}

/** The flat app icon / favicon: no tilt or shadow, so it stays crisp at 16px. */
export function appIcon() {
  return svg(
    400,
    400,
    `<path d="${BURST_PATH}" fill="${COLORS.extra}"/><path d="M178 92h44l-8 150h-28z M176 272h48v44h-48z" fill="#FFFFFF"/>`,
    "As Big As app icon",
  );
}
