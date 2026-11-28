import type { Place } from "./gazetteer";

/**
 * The slug share links use (`?place=asheboro-nc`). Built from the raw Census name so it
 * round-trips through the gazetteer exactly; changing it would break links already shared.
 */
export const placeSlug = (p: Place) =>
  `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${p.state.toLowerCase()}`;

/**
 * Census names for consolidated city-counties carry legal suffixes nobody searches for.
 * The handful above 100k people are named here; everything else passes through.
 */
const DISPLAY_NAMES: Record<string, string> = {
  "Indianapolis city (balance)|IN": "Indianapolis",
  "Nashville-Davidson metropolitan government (balance)|TN": "Nashville",
  "Louisville/Jefferson County metro government (balance)|KY": "Louisville",
  "Lexington-Fayette|KY": "Lexington",
  "Augusta-Richmond County consolidated government (balance)|GA": "Augusta",
  "Macon-Bibb County|GA": "Macon",
  "Athens-Clarke County unified government (balance)|GA": "Athens",
  "San Buenaventura (Ventura)|CA": "Ventura",
};

/** The name a person would use: "Nashville", not the Census's legal name. */
export function displayName(p: Pick<Place, "name" | "state">): string {
  return (
    DISPLAY_NAMES[`${p.name}|${p.state}`] ??
    p.name.replace(/\s*\(balance\)$/, "").trim()
  );
}

/** The comparison page URL segment: `/nyc/vs/nashville-tn/`. */
export const pageSlug = (p: Pick<Place, "name" | "state">) =>
  `${displayName(p).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${p.state.toLowerCase()}`;

export const STATE_NAMES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia",
  FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois",
  IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana",
  ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada",
  NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York",
  NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon",
  PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota",
  TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
  PR: "Puerto Rico",
};
