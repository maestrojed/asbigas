import type { ShapeStats } from "./shapes";
import { formatArea, formatCount, formatRatio } from "./format";

/**
 * Plain-text facts and FAQ for the comparison pages. This is the text search engines and
 * AI answer engines read, so every sentence states a number outright, and nothing is
 * phrased as a joke that could be quoted as fact. The sass lives in the splash.
 */

export interface CityStats {
  name: string;
  state: string;
  areaSqMi: number;
  population: number;
}

export interface Faq {
  q: string;
  a: string;
}

const density = (s: { population: number; areaSqMi: number }) => s.population / s.areaSqMi;

/** "about 10" / "about 1.4": counts of whole Manhattans read better rounded. */
function about(r: number): string {
  return formatRatio(r).replace("×", "");
}

export function paragraphs(
  city: CityStats,
  manhattan: ShapeStats,
  all: ShapeStats,
): string[] {
  const T = city.name;
  const out: string[] = [];

  // Size against Manhattan.
  const areaRatio = city.areaSqMi / manhattan.areaSqMi;
  if (areaRatio >= 1.05) {
    out.push(
      `${T} covers ${formatArea(city.areaSqMi)} of land, against Manhattan's ${formatArea(manhattan.areaSqMi)}. You could fit about ${about(areaRatio)} Manhattans inside it.`,
    );
  } else if (areaRatio <= 0.95) {
    out.push(
      `${T} covers ${formatArea(city.areaSqMi)} of land, so it would fit inside Manhattan (${formatArea(manhattan.areaSqMi)}) with ${formatArea(manhattan.areaSqMi - city.areaSqMi)} to spare.`,
    );
  } else {
    out.push(
      `${T} covers ${formatArea(city.areaSqMi)} of land, almost exactly the same as Manhattan's ${formatArea(manhattan.areaSqMi)}.`,
    );
  }

  // Crowding against Manhattan.
  const dCity = density(city);
  const dMan = density(manhattan);
  const dRatio = dMan / dCity;
  out.push(
    dRatio >= 1.05
      ? `Manhattan packs ${formatCount(dMan)} people into each square mile; ${T} averages ${formatCount(dCity)}. That makes Manhattan ${formatRatio(dRatio)} as crowded, so the same patch of ground in Manhattan holds ${formatRatio(dRatio)} the people.`
      : `${T} averages ${formatCount(dCity)} people per square mile, against Manhattan's ${formatCount(dMan)}. That makes ${T} the more crowded of the two.`,
  );

  // Against all five boroughs.
  const allArea = city.areaSqMi / all.areaSqMi;
  const allPop = city.population / all.population;
  const sizeClause =
    allArea >= 1.05
      ? `${T} is ${formatRatio(allArea)} its size`
      : allArea <= 0.95
        ? `New York City is ${formatRatio(1 / allArea)} the size of ${T}`
        : `${T} is about the same size`;
  out.push(
    `Against all five boroughs together (${formatArea(all.areaSqMi)}, ${formatCount(all.population)} people), ${sizeClause}, and New York holds ${formatRatio(1 / allPop)} as many people.`,
  );

  return out;
}

export function faqs(city: CityStats, manhattan: ShapeStats, all: ShapeStats): Faq[] {
  const T = city.name;
  const areaRatio = city.areaSqMi / manhattan.areaSqMi;
  const dCity = density(city);
  const dMan = density(manhattan);
  const dAll = density(all);

  return [
    {
      q: `How many Manhattans fit in ${T}?`,
      a:
        areaRatio >= 1
          ? `About ${about(areaRatio)}. ${T} has ${formatArea(city.areaSqMi)} of land and Manhattan has ${formatArea(manhattan.areaSqMi)}.`
          : `Less than one: ${T} would fit inside Manhattan. ${T} has ${formatArea(city.areaSqMi)} of land and Manhattan has ${formatArea(manhattan.areaSqMi)}.`,
    },
    {
      q: `Is ${T} bigger than New York City?`,
      a:
        city.areaSqMi > all.areaSqMi
          ? `By land area, yes. ${T} covers ${formatArea(city.areaSqMi)}; New York City's five boroughs cover ${formatArea(all.areaSqMi)}. New York still has far more people: ${formatCount(all.population)} against ${formatCount(city.population)}.`
          : `No. New York City's five boroughs cover ${formatArea(all.areaSqMi)} and hold ${formatCount(all.population)} people; ${T} covers ${formatArea(city.areaSqMi)} and holds ${formatCount(city.population)}.`,
    },
    {
      q: `Is ${T} more crowded than New York?`,
      a:
        dCity > dAll
          ? `Yes, on average. ${T} has ${formatCount(dCity)} people per square mile; New York City as a whole has ${formatCount(dAll)}. Manhattan alone is denser still, at ${formatCount(dMan)}.`
          : `No. ${T} has ${formatCount(dCity)} people per square mile. New York City as a whole has ${formatCount(dAll)}, and Manhattan alone has ${formatCount(dMan)}.`,
    },
    {
      q: `How big is ${T} in square miles?`,
      a: `${T} covers ${formatArea(city.areaSqMi)} of land and had an estimated ${formatCount(city.population)} residents in 2024, according to the U.S. Census Bureau.`,
    },
  ];
}
