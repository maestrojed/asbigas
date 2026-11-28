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
  headline: string;
  areaNote: string;
  popNote: string | null;
}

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

  if (!place.population) {
    return { headline: `${areaClause}.`, areaNote, popNote: null };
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

  return {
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

  return `Same patch of ground — ${place.name} stacked ${formatRatio(popRatio).replace("×", "")} deep.`;
}
