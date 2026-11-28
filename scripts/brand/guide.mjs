import { COLORS } from "./logos.mjs";

/**
 * The brand guidelines as print HTML (US Letter, landscape). Chrome prints it to PDF.
 * Everything is inline (fonts as data URIs, logos as SVG), so the file stands alone.
 */

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function cmyk(hex) {
  const [r, g, b] = rgb(hex).map((v) => v / 255);
  const k = 1 - Math.max(r, g, b);
  if (k === 1) return [0, 0, 0, 100];
  return [(1 - r - k) / (1 - k), (1 - g - k) / (1 - k), (1 - b - k) / (1 - k), k].map((v) => Math.round(v * 100));
}

const SWATCHES = [
  { name: "Taxi", hex: COLORS.taxi, role: "The ground. Mastheads, buttons, the shape on the map. Our loudest, most-used colour.", text: COLORS.ink },
  { name: "Ink", hex: COLORS.ink, role: "All type, every border, every hard shadow. Never pure #000.", text: COLORS.white },
  { name: "Extra", hex: COLORS.extra, role: "The starburst and the splash banner. Breaking news only: use it sparingly.", text: COLORS.white },
  { name: "Newsprint", hex: COLORS.newsprint, role: "Quiet backgrounds: tables, inputs, long reading.", text: COLORS.ink },
  { name: "White", hex: COLORS.white, role: "Panels and cards that sit on Taxi or the map.", text: COLORS.ink, border: true },
];

const PAIRS = [
  ["Ink on Taxi", COLORS.ink, COLORS.taxi],
  ["Ink on Newsprint", COLORS.ink, COLORS.newsprint],
  ["White on Extra", COLORS.white, COLORS.extra],
  ["Taxi on Ink", COLORS.taxi, COLORS.ink],
  ["White on Taxi", COLORS.white, COLORS.taxi],
  ["Extra on Taxi", COLORS.extra, COLORS.taxi],
];

const MANHATTAN =
  "M52 2 L60 6 L58 22 L53 44 L42 70 L37 73 L35 66 L40 44 L46 22 Z";

export function guideHtml({ logos, fonts, shareCard }) {
  /** A logo sized to fit a w×h px box (aspect kept); without a box, at its native size. */
  const L = (name, w, h = w) => {
    const svg = logos[name];
    if (!w) return svg;
    const [, vw, vh] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
    const k = Math.min(w / vw, h / vh);
    return svg.replace(/width="[\d.]+" height="[\d.]+"/, `width="${Math.round(vw * k)}" height="${Math.round(vh * k)}"`);
  };
  const recoloured = L("asbigas-primary-color").replaceAll(COLORS.extra, "#2E5BFF");

  const page = (n, title, body, opts = {}) => `
<section class="page ${opts.cls ?? ""}">
  ${opts.bare ? "" : `<header class="ph"><span class="kicker">${String(n).padStart(2, "0")}</span><h2>${title}</h2></header>`}
  ${body}
  ${opts.bare ? "" : `<footer class="pf"><span>As Big As · Brand guidelines</span><span>${n}</span></footer>`}
</section>`;

  const swatch = (s) => {
    const [r, g, b] = rgb(s.hex);
    const [c, m, y, k] = cmyk(s.hex);
    return `<div class="sw">
      <div class="chip" style="background:${s.hex};color:${s.text};${s.border ? "border:2px solid #111;" : ""}">${s.name}</div>
      <dl><dt>HEX</dt><dd>${s.hex}</dd><dt>RGB</dt><dd>${r} ${g} ${b}</dd><dt>CMYK*</dt><dd>${c} ${m} ${y} ${k}</dd></dl>
      <p>${s.role}</p></div>`;
  };

  const pair = ([label, fg, bg]) => {
    const ratio = contrast(fg, bg);
    const ok = ratio >= 4.5 ? "Body text OK" : ratio >= 3 ? "Large type only" : "Don't use for text";
    const cls = ratio >= 4.5 ? "pass" : ratio >= 3 ? "warn" : "fail";
    return `<div class="pair" style="background:${bg};color:${fg};${bg === COLORS.white ? "border:2px solid #111;" : ""}">
      <span class="pl">Aa</span><span class="pt">${label}<br><b>${ratio.toFixed(1)}:1</b></span>
      <span class="badge ${cls}">${ok}</span></div>`;
  };

  const dont = (label, art) => `<figure class="dont"><div class="dart">${art}</div><figcaption><b>✕</b> ${label}</figcaption></figure>`;

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>As Big As — Brand guidelines</title>
<style>
@font-face{font-family:Anton;src:url(data:font/ttf;base64,${fonts.anton}) format("truetype")}
@font-face{font-family:Inter;font-weight:400;src:url(data:font/ttf;base64,${fonts.inter400}) format("truetype")}
@font-face{font-family:Inter;font-weight:600;src:url(data:font/ttf;base64,${fonts.inter600}) format("truetype")}
@font-face{font-family:Inter;font-weight:800;src:url(data:font/ttf;base64,${fonts.inter800}) format("truetype")}
@page{size:11in 8.5in;margin:0}
*{box-sizing:border-box}
html,body{margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Inter,sans-serif;color:#111;font-size:11pt;line-height:1.45}
.page{width:11in;height:8.5in;padding:.55in .65in .45in;position:relative;overflow:hidden;page-break-after:always;background:#fff;display:flex;flex-direction:column}
.page:last-child{page-break-after:auto}
.ph{display:flex;align-items:baseline;gap:14px;border-bottom:5px solid #111;padding-bottom:8px;margin-bottom:22px}
.kicker{font-family:Anton;font-size:22pt;color:#E4002B}
h2{font-family:Anton;font-weight:400;text-transform:uppercase;font-size:34pt;line-height:1;margin:0}
h3{font-family:Anton;font-weight:400;text-transform:uppercase;font-size:15pt;margin:0 0 6px;letter-spacing:.01em}
p{margin:0 0 8px}
.pf{position:absolute;left:.65in;right:.65in;bottom:.25in;display:flex;justify-content:space-between;font-size:8pt;font-weight:600;color:#555;border-top:1px solid #ccc;padding-top:5px}
.lede{font-size:13pt;max-width:7.6in}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:28px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:22px}
.card{border:3px solid #111;box-shadow:6px 6px 0 #111;padding:16px;background:#fff}
.tile{display:flex;align-items:center;justify-content:center;border:3px solid #111}
.tile svg{display:block}
.small{font-size:9pt;color:#333}
ul{margin:0;padding-left:16px} li{margin-bottom:4px}
/* cover */
.cover{background:#FFD100;padding:0}
.cover .wrap{flex:1;display:grid;grid-template-columns:4.3in 1fr;align-items:center;gap:.4in;padding:.6in .8in}
.cover h1{font-family:Anton;font-weight:400;text-transform:uppercase;font-size:70pt;line-height:.9;margin:0}
.cover .band{background:#111;color:#FFD100;font-family:Anton;font-size:20pt;padding:14px .8in;display:flex;justify-content:space-between}
.cover .band span:last-child{color:#fff}
/* colour */
.sws{display:grid;grid-template-columns:repeat(5,1fr);gap:16px}
.chip{height:1.35in;display:flex;align-items:flex-end;padding:10px;font-family:Anton;font-size:20pt;text-transform:uppercase}
.sw dl{display:grid;grid-template-columns:auto 1fr;gap:1px 8px;margin:8px 0 6px;font-size:8.5pt}
.sw dt{font-weight:800}.sw dd{margin:0;font-variant-numeric:tabular-nums}
.sw p{font-size:8.5pt;line-height:1.35}
.ratio{display:flex;height:22px;border:2px solid #111;margin-top:14px}
.pairs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}
.pair{display:grid;grid-template-columns:auto 1fr;grid-template-rows:auto auto;column-gap:12px;align-items:center;padding:10px 12px}
.pl{font-family:Anton;font-size:30pt;grid-row:span 2;line-height:1}
.pt{font-size:9pt;line-height:1.25}
.badge{font-size:7.5pt;font-weight:800;text-transform:uppercase;letter-spacing:.06em;justify-self:start;padding:2px 6px;margin-top:4px;background:#fff;color:#111;border:1.5px solid #111}
.badge.fail{background:#111;color:#fff}
/* type */
.spec{font-family:Anton;text-transform:uppercase;line-height:.95}
/* don'ts */
.donts{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}
.dont{margin:0}
.dart{height:1.65in;border:3px solid #111;background:#F4F1EA;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
.dart svg{height:1.25in;width:auto}
.dont figcaption{font-size:9pt;margin-top:6px;font-weight:600}
.dont figcaption b{color:#E4002B}
/* voice */
.say{display:grid;grid-template-columns:1fr 1fr;gap:0;border:3px solid #111}
.say div{padding:10px 14px;font-size:10pt}
.say .h{font-family:Anton;text-transform:uppercase;font-size:13pt;background:#111;color:#FFD100}
.say .h.no{color:#fff;background:#E4002B}
.say div:nth-child(n+3){border-top:1.5px solid #111}
.say div:nth-child(odd){border-right:1.5px solid #111}
.splash{background:#E4002B;color:#fff;font-family:Anton;text-transform:uppercase;font-size:16pt;padding:6px 12px;border:3px solid #111;display:inline-block}
code{font-family:ui-monospace,Menlo,monospace;font-size:9pt;background:#F4F1EA;padding:1px 4px}
table.files{border-collapse:collapse;width:100%;font-size:9pt}
table.files th,table.files td{border-bottom:1px solid #ccc;padding:5px 6px;text-align:left;vertical-align:top}
table.files th{background:#111;color:#FFD100;font-weight:800}
</style></head><body>

${page(0, "", `<div class="wrap">
  <div>${L("asbigas-primary-color", 360)}</div>
  <div><h1>Brand<br>guidelines</h1>
  <p style="font-size:15pt;font-weight:600;margin-top:18px;max-width:4.6in">How As Big As looks, sounds and behaves. Logos, colour, type, graphic elements and voice, in eleven pages.</p>
  <p class="small" style="margin-top:14px">Version 1.0 · November 2026 · asbigas.com</p></div>
</div>
<div class="band"><span>ASBIGAS.COM</span><span>DROP NEW YORK ON ANY TOWN</span></div>`, { cls: "cover", bare: true })}

${page(1, "The idea", `<div class="grid2" style="flex:1">
  <div>
    <p class="lede"><b>As Big As drops New York City onto any town</b> so people can feel the difference in size and in crowding, at true ground scale. Drag Manhattan onto your hometown; the numbers update as it moves.</p>
    <p>The brand is a <b>New York tabloid front page</b>: loud yellow, black ink, a red starburst, headlines that shout. Comparisons are delivered as breaking news, because the surprise ("same patch of ground, 59 times the people") is the whole point.</p>
    <h3 style="margin-top:18px">Three things we always are</h3>
    <ul>
      <li><b>Loud, not messy.</b> Big type, flat colour, hard edges. Never gradients, glows or soft shadows.</li>
      <li><b>Sassy about size, never mean about places.</b> We tease the scale, not the people who live there.</li>
      <li><b>Exact underneath.</b> The headline can shout; the numbers beneath it are always precise and sourced.</li>
    </ul>
  </div>
  <div style="display:flex;flex-direction:column;gap:16px">
    <div class="card" style="background:#FFD100"><h3>Name</h3><p>Write it <b>As Big As</b> in sentences. The domain is <b>asbigas.com</b> (lowercase). In headlines and the wordmark, all caps: AS BIG AS. Never "Asbigas" or "ABA".</p></div>
    <div class="card"><h3>Lines we use</h3>
      <p class="spec" style="font-size:22pt">Drop New York on any town.</p>
      <p class="spec" style="font-size:22pt;color:#E4002B">Go on, we'll wait.</p>
      <p class="small">The first explains; the second is the wink. They work together or alone.</p></div>
  </div>
</div>`)}

${page(2, "The logo family", `<div class="grid3" style="align-items:start">
  <div><div class="tile" style="background:#FFD100;height:2.6in;padding:18px">${L("asbigas-primary-color", 205)}</div>
    <h3 style="margin-top:12px">Primary · with name</h3>
    <p class="small">The starburst with AS / BIG / AS! inside. Use it whenever there's room: covers, share cards, merch, the first thing people see.</p></div>
  <div><div class="tile" style="background:#FFD100;height:2.6in;padding:18px">${L("asbigas-mark-color", 205)}</div>
    <h3 style="margin-top:12px">Mark · without name</h3>
    <p class="small">The starburst with a single "!". For small spaces and repeat appearances once the name is already on the page: avatars, stickers, result stamps.</p></div>
  <div><div class="tile" style="background:#FFD100;height:2.6in;padding:14px">${L("asbigas-horizontal-color", 270, 200)}</div>
    <h3 style="margin-top:12px">Horizontal</h3>
    <p class="small">Mark plus the AS BIG AS wordmark, for wide, short spaces: site headers, email footers, banners.</p></div>
</div>
<div class="grid2" style="margin-top:22px">
  <div class="card"><h3>The starburst is the brand</h3><p class="small">A 20-point burst, always tilted 8° anticlockwise, with a hard Ink shadow offset down and to the right. The tilt and shadow are what make it a sticker slapped on a front page rather than a badge.</p></div>
  <div class="card"><h3>App icon</h3><div style="display:flex;gap:14px;align-items:center"><div style="width:.8in;flex:none">${L("asbigas-app-icon", 72)}</div><p class="small">At favicon and app-icon sizes the burst goes flat: no tilt, no shadow, no outline, so it stays crisp at 16 pixels. Use this version only below about 64px.</p></div></div>
</div>`)}

${page(3, "Clear space & size", `<div class="grid2" style="flex:1">
  <div>
    <div style="position:relative;width:3.6in;height:3.6in;margin:0 auto;background:#F4F1EA;border:2px dashed #E4002B">
      <div style="position:absolute;inset:.6in;background:#FFD100">${L("asbigas-primary-color", 220)}</div>
      <span style="position:absolute;top:.18in;left:50%;transform:translateX(-50%);font-weight:800;font-size:9pt;color:#E4002B">X</span>
      <span style="position:absolute;left:.2in;top:50%;transform:translateY(-50%);font-weight:800;font-size:9pt;color:#E4002B">X</span>
    </div>
    <p class="small" style="text-align:center;margin-top:10px">X = one quarter of the burst's width. Keep at least X clear on every side.</p>
  </div>
  <div>
    <h3>Clear space</h3>
    <p>Give the logo room equal to a quarter of the burst's width on every side. Nothing (text, photo edges, other logos) enters that space. The shadow counts as part of the logo.</p>
    <h3 style="margin-top:18px">Minimum sizes</h3>
    <table class="files"><tr><th>Version</th><th>Screen</th><th>Print</th></tr>
      <tr><td>Primary (with name)</td><td>96 px wide</td><td>0.75 in / 19 mm</td></tr>
      <tr><td>Horizontal</td><td>140 px wide</td><td>1.25 in / 32 mm</td></tr>
      <tr><td>Mark</td><td>40 px wide</td><td>0.4 in / 10 mm</td></tr>
      <tr><td>App icon</td><td>16 px</td><td>n/a</td></tr></table>
    <p class="small" style="margin-top:10px">Below the primary minimum, the AS and AS! lines get too small to read: switch to the mark or the horizontal version.</p>
    <div style="display:flex;align-items:flex-end;gap:18px;margin-top:16px">
      <div style="width:96px">${L("asbigas-primary-color", 96)}</div><div style="width:140px">${L("asbigas-horizontal-color", 140, 999)}</div><div style="width:40px">${L("asbigas-mark-color", 40)}</div><div style="width:16px">${L("asbigas-app-icon", 16)}</div>
    </div>
  </div>
</div>`)}

${page(4, "Logo colourways", `<div class="grid3" style="grid-template-columns:repeat(4,1fr);gap:16px">
  <div><div class="tile" style="background:#FFD100;height:2.1in;padding:16px">${L("asbigas-primary-color", 160)}</div><h3 style="margin-top:10px">Colour</h3><p class="small">On Taxi, White or Newsprint. The default everywhere.</p></div>
  <div><div class="tile" style="background:#111;height:2.1in;padding:16px">${L("asbigas-primary-color-dark", 160)}</div><h3 style="margin-top:10px">Colour, dark</h3><p class="small">On Ink or dark photos. The shadow turns Taxi so the burst still lifts off the page.</p></div>
  <div><div class="tile" style="background:#fff;height:2.1in;padding:16px">${L("asbigas-primary-black", 160)}</div><h3 style="margin-top:10px">Black</h3><p class="small">One-colour printing, stamps, engraving, fax-grade jobs. Lettering is knocked out.</p></div>
  <div><div class="tile" style="background:#E4002B;height:2.1in;padding:16px">${L("asbigas-primary-white", 160)}</div><h3 style="margin-top:10px">White</h3><p class="small">One colour on Extra, Ink or a strong photo. Lettering is knocked out.</p></div>
</div>
<div class="grid3" style="grid-template-columns:repeat(4,1fr);gap:16px;margin-top:18px">
  <div class="tile" style="background:#F4F1EA;height:1in;padding:10px 14px">${L("asbigas-horizontal-color", 185, 74)}</div>
  <div class="tile" style="background:#111;height:1in;padding:10px 14px">${L("asbigas-horizontal-color-dark", 185, 74)}</div>
  <div class="tile" style="background:#fff;height:1in;padding:10px 14px">${L("asbigas-horizontal-black", 185, 74)}</div>
  <div class="tile" style="background:#E4002B;height:1in;padding:10px 14px">${L("asbigas-horizontal-white", 185, 74)}</div>
</div>
<p class="small" style="margin-top:14px">The mark follows the same four colourways. Every version is supplied as outlined SVG and as transparent PNG; see page 11.</p>`)}

${page(5, "Logo don'ts", `<div class="donts">
  ${dont("Stretch or squash it", `<div style="transform:scaleX(1.7)">${L("asbigas-primary-color")}</div>`)}
  ${dont("Recolour the burst", recoloured)}
  ${dont("Add glows, blur or soft shadows", `<div style="filter:drop-shadow(0 8px 10px rgba(0,0,0,.55)) blur(.6px)">${L("asbigas-primary-color")}</div>`)}
  ${dont("Straighten it or change the tilt", `<div style="transform:rotate(22deg)">${L("asbigas-primary-color")}</div>`)}
  ${dont("Retype the name in another font", `<span style="font-family:Georgia,serif;font-style:italic;font-size:30pt">As Big As</span>`)}
  ${dont("Use the Manhattan outline as a logo", `<svg viewBox="30 0 40 76" style="height:1.2in"><path d="${MANHATTAN}" fill="#FFD100" stroke="#111" stroke-width="1.2"/></svg>`)}
  ${dont("Add taxi checkers or NYC clichés", `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><div style="height:1in">${L("asbigas-mark-color").replace('width="430" height="430"', 'width="96" height="96"')}</div><div style="width:1.6in;height:16px;background:repeating-conic-gradient(#111 0 25%,#fff 0 50%) 0 0/16px 16px"></div></div>`)}
  ${dont("Crowd it or place it on busy images", `<div style="position:absolute;inset:0;background:repeating-linear-gradient(45deg,#2E5BFF 0 10px,#FFD100 10px 20px)"></div><div style="position:relative">${L("asbigas-primary-color")}</div>`)}
</div>
<p class="small" style="margin-top:16px">As Big As covers every city, not only New York. The logo never depicts a specific place: no skylines, no borough outlines, no landmarks.</p>`)}

${page(6, "Colour", `<div class="sws">${SWATCHES.map(swatch).join("")}</div>
<div class="ratio"><div style="flex:45;background:#FFD100"></div><div style="flex:25;background:#111"></div><div style="flex:15;background:#F4F1EA"></div><div style="flex:10;background:#fff"></div><div style="flex:5;background:#E4002B"></div></div>
<p class="small" style="margin-top:6px">Roughly how much of each, across a typical page: lots of Taxi and Ink, a little Extra. If red starts to dominate, nothing feels urgent any more.</p>
<p class="small" style="margin-top:auto">*CMYK values are straight conversions for reference. Print yellows and reds shift a lot between printers and papers: always approve a physical proof against the screen colour.</p>`)}

${page(7, "Colour pairings", `<p>Contrast ratios are measured to WCAG 2.1. Body text needs 4.5:1; large headlines (24px+, or 19px bold) need 3:1.</p>
<div class="pairs">${PAIRS.map(pair).join("")}</div>
<div class="grid2" style="margin-top:20px">
  <div class="card"><h3>Do</h3><ul class="small"><li>Ink type on Taxi, Newsprint or White.</li><li>White type on Extra (splash banners, the starburst).</li><li>Taxi type on Ink (the masthead band, table headers).</li></ul></div>
  <div class="card"><h3>Don't</h3><ul class="small"><li>White type on Taxi: it disappears.</li><li>Extra type on Taxi below headline size: it vibrates.</li><li>Grey type lighter than #555 on Newsprint.</li></ul></div>
</div>`)}

${page(8, "Typography", `<div class="grid2" style="grid-template-columns:1.25fr 1fr">
  <div>
    <p class="spec" style="font-size:66pt">Anton</p>
    <p class="spec" style="font-size:22pt;color:#555">ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789 !?&amp;</p>
    <p class="small" style="margin-top:8px"><b>Headlines, splashes, stamps, the wordmark.</b> Always uppercase, tight leading (0.9–1.0), no letter-spacing added. Free from Google Fonts (SIL Open Font License).</p>
    <p style="font-size:44pt;font-weight:800;line-height:1;margin-top:20px">Inter</p>
    <p style="font-size:13pt;margin:6px 0">Regular 400 · <b style="font-weight:600">SemiBold 600</b> · <b style="font-weight:800">ExtraBold 800</b></p>
    <p class="small"><b>Everything people read:</b> body copy, numbers, labels, buttons. Sentence case. ExtraBold for buttons and labels, SemiBold for figures, Regular for reading. Also free (SIL OFL).</p>
  </div>
  <div class="card" style="align-self:start">
    <h3>Scale</h3>
    <p class="spec" style="font-size:40pt;margin:4px 0">Headline</p><p class="small">Anton · 40–72pt · the question or the splash</p>
    <p class="spec" style="font-size:22pt;margin:10px 0 4px">Section title</p><p class="small">Anton · 20–26pt</p>
    <p style="font-size:13pt;font-weight:800;margin:10px 0 4px">Lead sentence</p><p class="small">Inter ExtraBold · 13–15pt · the precise answer</p>
    <p style="font-size:11pt;margin:10px 0 4px">Body copy reads at 11pt in print and 15–17px on screen.</p><p class="small">Inter Regular</p>
    <p style="font-size:8pt;font-weight:800;letter-spacing:.12em;text-transform:uppercase;margin:10px 0 4px">Label</p><p class="small">Inter ExtraBold · caps · +12% tracking</p>
  </div>
</div>`)}

${page(9, "Graphic elements", `<div class="grid3">
  <div class="card"><h3>The stamp</h3>
    <div style="display:flex;justify-content:center;margin:6px 0 10px"><svg viewBox="0 0 430 430" style="width:1.4in">${L("asbigas-mark-color").match(/<g transform="translate[^]*<\/g>/)[0].replace(/<path d="[^"]*" fill="#FFFFFF"\/>/, "")}<text x="215" y="210" text-anchor="middle" font-family="Anton" font-size="110" fill="#fff" transform="rotate(-8 215 215)">28X</text><text x="215" y="290" text-anchor="middle" font-family="Anton" font-size="58" fill="#fff" transform="rotate(-8 215 215)">BIGGER!</text></svg></div>
    <p class="small">The empty burst carries a result: a number and one word ("28X BIGGER!", "FITS INSIDE!", "TWINS!"). Anton has no × sign, so stamps use a capital X. Two lines, never more.</p></div>
  <div class="card"><h3>Hard shadow & thick rules</h3>
    <div style="border:3px solid #111;box-shadow:6px 6px 0 #111;padding:12px;margin:6px 6px 16px 0;font-weight:800">A panel, a button, a card</div>
    <p class="small">Ink borders 2–4px. Shadows are solid Ink, offset 4–6px down-right, never blurred. Buttons press in by moving into their shadow.</p></div>
  <div class="card"><h3>The splash banner</h3>
    <div class="splash" style="margin:6px 0 14px">Houston sprawls 28X wider. Manhattan shrugs</div>
    <p class="small">Extra red, white Anton caps, full-width under the masthead. One per page, two lines at most.</p></div>
</div>
<div class="grid2" style="margin-top:20px">
  <div class="card" style="background:#FFD100"><h3>The masthead</h3><p class="small">A Taxi bar with a 4px Ink rule beneath it: the mark at the left, the AS BIG AS wordmark beside it, one action on the right.</p></div>
  <div class="card"><h3>On maps</h3><p class="small">The dropped shape is Taxi at 55% opacity with a 2.5px Ink outline, so streets show through and the edge stays sharp on any basemap.</p></div>
</div>`)}

${page(10, "Voice & tone", `<div class="grid2" style="grid-template-columns:1fr 1.15fr">
  <div>
    <p class="lede">We write like a New York tabloid that also happens to be right. <b>The splash shouts; the sentence underneath is exact.</b></p>
    <h3 style="margin-top:14px">Splash formula</h3>
    <p class="small">Short, present tense, under 60 characters, place names in full. Pick the angle the numbers give you: sprawl, crowding, a dead heat, a town that fits in Manhattan's pocket.</p>
    <p style="margin-top:10px"><span class="splash" style="font-size:13pt">Manhattan swallows Asheboro whole!</span></p>
    <p class="small" style="margin-top:8px">followed by: <i>Manhattan is 1.2× the size of Asheboro, NC, but holds 59× the people.</i></p>
    <h3 style="margin-top:14px">Microcopy</h3>
    <p class="small">"Pick a town. Any town…" · "Picking on Asheboro, NC" · "Currently sitting on ≈ 41,000 people" · "Okay, send Manhattan home" · "Link copied. Go brag."</p>
  </div>
  <div class="say">
    <div class="h">We say</div><div class="h no">We don't say</div>
    <div>Houston sprawls 28× wider. Manhattan shrugs.</div><div>Houston is a boring, empty sprawl.</div>
    <div>Fits inside!</div><div>1.2× smaller (that isn't a number).</div>
    <div>Same patch of ground, but it's Asheboro stacked 59 deep. Cozy.</div><div>Asheboro is tiny and nobody lives there.</div>
    <div>Chicago is 10× the size of Manhattan, but holds only 1.6× the people.</div><div>Chicago is way bigger. (Bigger how? Says who?)</div>
    <div>Cookies? Just one kind.</div><div>We value your privacy and use cookies to enhance your experience.</div>
  </div>
</div>`)}

${page(11, "In use & files", `<div class="grid2" style="grid-template-columns:1.1fr 1fr">
  <div>
    <img src="data:image/png;base64,${shareCard}" style="width:100%;border:3px solid #111;box-shadow:6px 6px 0 #111" alt="As Big As share card">
    <p class="small" style="margin-top:12px">Share cards are 1200 × 630: Taxi ground, the burst on the left, an Anton headline, and an Ink band with ASBIGAS.COM.</p>
  </div>
  <div>
    <h3>Art files</h3>
    <table class="files">
      <tr><th>File</th><th>Use</th></tr>
      <tr><td><code>asbigas-primary-*</code></td><td>The logo, with the name in the burst</td></tr>
      <tr><td><code>asbigas-mark-*</code></td><td>The burst with "!", without the name</td></tr>
      <tr><td><code>asbigas-horizontal-*</code></td><td>Mark + wordmark, for wide spaces</td></tr>
      <tr><td><code>asbigas-app-icon</code></td><td>Flat icon for 16–64px only</td></tr>
      <tr><td><code>*-color</code> / <code>*-color-dark</code></td><td>Light / dark backgrounds</td></tr>
      <tr><td><code>*-black</code> / <code>*-white</code></td><td>One-colour, lettering knocked out</td></tr>
    </table>
    <p class="small" style="margin-top:10px"><b>SVG</b> (logo/svg): vector, lettering converted to outlines, so no font is needed. Use for print, merch and the web. <b>PNG</b> (logo/png): 2048px wide, transparent background, for slides and documents.</p>
    <p class="small">Fonts: Anton and Inter, free from fonts.google.com.</p>
  </div>
</div>`)}

</body></html>`;
}
