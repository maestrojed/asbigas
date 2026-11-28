import type { Place } from "./gazetteer";
import type { ShapeStats } from "./shapes";

/**
 * The headline sentence is the product. Everything else on the page supports it.
 *
 * Ratios are stated with the larger thing first, because "Manhattan is 0.08× the size of
 * Chicago" is a number people have to decode, while "Chicago is 13× the size of
 * Manhattan" is a fact people can picture.
 */

export function formatRatio(r: number): string {
  if (r >= 100) return `${Math.round(r)}×`;
  if (r >= 10) return `${Math.round(r)}×`;
  if (r >= 2) return `${r.toFixed(1).replace(/\.0$/, "")}×`;
  return `${r.toFixed(1)}×`;
}

export function formatCount(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function formatArea(sqMi: number): string {
  // One decimal below 100 so the table agrees with the headline: rounding 22.81 and
  // 19.53 to "23" and "20" makes the stated 1.2x ratio look like arithmetic error.
  return `${sqMi.toFixed(sqMi < 100 ? 1 : 0)} sq mi`;
}

export function formatDensity(population: number, areaSqMi: number): string {
  if (!areaSqMi) return "—";
  return `${formatCount(population / areaSqMi)}/sq mi`;
}

export interface Comparison {
  /** The tabloid splash: short, sassy, and allowed to round off the nuance. */
  splash: string;
  /** Two lines for the starburst stamp, e.g. "28×" / "Bigger!". */
  stamp: { top: string; bottom: string };
  /** The precise sentence. The splash gets attention; this is what it actually means. */
  headline: string;
  areaNote: string;
  popNote: string | null;
}

/**
 * Picks a quip deterministically from the place and shape, so a shared link shows the
 * same splash to everyone, while different towns still get different jokes.
 */
function pick(options: string[], seed: string): string {
  // FNV-1a plus a final mix. A plain *31 hash left near-identical seeds (every town
  // against Manhattan shares the same suffix) landing on the same quip far too often.
  let h = 0x811c9dc5;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return options[(h >>> 0) % options.length];
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");
}

/**
 * Splash templates, keyed by the shape of the comparison. {T} is the town, {S} the NYC
 * shape, {a} the area ratio and {p} the population ratio, both without the ×. Sassy
 * about size and crowds, never mean about the town itself.
 */
const SPLASHES = {
  twins: [
    "Dead heat! {T} and {S} are twins",
    "{T}, meet your long-lost twin, {S}",
  ],
  // The town covers more ground, and NYC packs it far tighter.
  townBiggerSparse: [
    "{T}: all that land, and where is everybody?",
    "{T} sprawls {a}× wider. {S} shrugs",
    "{T} has room to spare. {S} has neighbors",
  ],
  townBiggerEven: [
    "{T} takes it, fair and square",
    "Bigger is bigger: {T} wins this round",
  ],
  townBiggerDenser: ["{T} is bigger AND busier. Ouch, {S}"],
  townBiggerNoPop: ["{T} is {a}× bigger. Moving on"],
  // NYC covers more ground.
  shapeBiggerDense: [
    "{S} swallows {T} whole!",
    "{T} could fit in {S}'s pocket",
    "Shock! {S} crams in {p}× the people",
  ],
  shapeBiggerEven: [
    "{S} eats {T} for breakfast",
    "{S} wins. {T} keeps its charm",
  ],
  shapeBiggerSparse: ["Tiny {T} out-crowds {S}!"],
  shapeBiggerNoPop: ["{S} swallows {T} whole!"],
};

export function compare(shape: ShapeStats, place: Place): Comparison {
  const label = `${place.name}, ${place.state}`;
  const areaRatio = shape.areaSqMi / place.areaSqMi;
  const areaNote = `${formatArea(shape.areaSqMi)} vs ${formatArea(place.areaSqMi)}`;

  const sameSize = areaRatio > 0.95 && areaRatio < 1.05;
  const areaSubject = sameSize || areaRatio >= 1 ? shape.name : label;
  const areaOther = areaSubject === shape.name ? label : shape.name;
  const areaTimes = Math.max(areaRatio, 1 / areaRatio);
  const areaClause = sameSize
    ? `${shape.name} is almost exactly the size of ${label}`
    : `${areaSubject} is ${formatRatio(areaTimes)} the size of ${areaOther}`;

  const townBigger = !sameSize && areaRatio < 1;
  // "1.2× smaller" is not a thing, so a smaller town gets "Fits inside!" instead.
  const stamp = sameSize
    ? { top: "≈", bottom: "Twins!" }
    : townBigger
      ? { top: formatRatio(areaTimes), bottom: "Bigger!" }
      : { top: "Fits", bottom: "inside!" };

  const seed = `${place.name}|${place.state}|${shape.id}`;
  const vars = {
    T: place.name,
    // "All of NYC's pocket" trips over itself; in a splash the whole city is just NYC.
    S: shape.id === "nyc" ? "NYC" : shape.name,
    a: formatRatio(areaTimes).replace("×", ""),
    p: "",
  };

  if (!place.population) {
    const options = sameSize
      ? SPLASHES.twins
      : townBigger
        ? SPLASHES.townBiggerNoPop
        : SPLASHES.shapeBiggerNoPop;
    return {
      splash: fill(pick(options, seed), vars),
      stamp,
      headline: `${areaClause}.`,
      areaNote,
      popNote: null,
    };
  }

  const popRatio = shape.population / place.population;
  const popSubject = popRatio >= 1 ? shape.name : label;
  const popTimes = Math.max(popRatio, 1 / popRatio);

  // The surprise worth flagging is a mismatch between the two ratios — the density gap —
  // not which place happens to be larger. Manhattan being 1.2x the size of Asheboro and
  // holding 59x the people is the entire point of the app, and it earns a "but" even
  // though Manhattan is the bigger of the two on both counts.
  const density =
    shape.population / shape.areaSqMi / (place.population / place.areaSqMi);
  const conjunction = density > 2 || density < 0.5 ? "but" : "and";

  // "only" when a huge difference in ground area buys almost no difference in people.
  const emphasis = popTimes < 2 && areaTimes >= 5 ? "only " : "";

  // At parity, "holds 1.0x the people" is a number pretending to be a fact. Say it plainly.
  const popPhrase =
    popTimes < 1.05
      ? "holds about the same number of people"
      : `holds ${emphasis}${formatRatio(popTimes)} the people`;

  // Don't restate the subject when both clauses are about the same place: "Manhattan is
  // 1.2x the size of Asheboro, but holds 59x the people" rather than "...but Manhattan
  // holds 59x the people".
  const popClause =
    popSubject === areaSubject || popTimes < 1.05
      ? `${conjunction} ${popPhrase}`
      : `${conjunction} ${popSubject} ${popPhrase}`;

  // density > 1: the NYC shape is the more crowded of the two.
  const evenDensity = density <= 2 && density >= 0.5;
  const options = sameSize
    ? SPLASHES.twins
    : townBigger
      ? evenDensity
        ? SPLASHES.townBiggerEven
        : density > 2
          ? SPLASHES.townBiggerSparse
          : SPLASHES.townBiggerDenser
      : evenDensity
        ? SPLASHES.shapeBiggerEven
        : density > 2
          ? SPLASHES.shapeBiggerDense
          : SPLASHES.shapeBiggerSparse;
  vars.p = formatRatio(popRatio).replace("×", "");
  // "crams in 0.4× the people" would be nonsense; that template only reads right when
  // the NYC shape holds more people.
  const usable = options.filter((t) => !t.includes("{p}") || popRatio >= 1.05);

  return {
    splash: fill(pick(usable, seed), vars),
    stamp,
    headline: `${areaClause}, ${popClause}.`,
    areaNote,
    popNote: `${formatCount(shape.population)} vs ${formatCount(place.population)}`,
  };
}

/**
 * The stacking line — the framing that makes the density gap concrete. Only shown when
 * the two footprints are close enough in size that "stacked N deep" is literally true
 * rather than a figure of speech.
 */
export function stackingLine(shape: ShapeStats, place: Place): string | null {
  if (!place.population) return null;
  const areaRatio = shape.areaSqMi / place.areaSqMi;
  if (areaRatio < 0.8 || areaRatio > 1.25) return null;

  const popRatio = shape.population / place.population;
  if (popRatio < 3) return null;

  return `Same patch of ground, but it's ${place.name} stacked ${formatRatio(popRatio).replace("×", "")} deep. Cozy.`;
}
