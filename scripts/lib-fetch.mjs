import fs from "node:fs";
import path from "node:path";

const CACHE = path.join(process.cwd(), ".cache");

/**
 * Download a URL into .cache/ once and reuse it on later runs. These are large,
 * slow-moving government files; re-fetching them on every build wastes minutes and
 * hammers census.gov for no benefit. Delete .cache/ to force a refresh.
 */
export async function cached(name, url) {
  fs.mkdirSync(CACHE, { recursive: true });
  const dest = path.join(CACHE, name);
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) {
    console.log(`  cached  ${name}`);
    return dest;
  }
  console.log(`  fetch   ${name}  <- ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  return dest;
}

/** Split a CSV line, honouring double-quoted fields (place names contain commas). */
export function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; } else { quoted = false; }
      } else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Census bulk files are Latin-1, not UTF-8 — place names like "Española" decode to
 * mojibake if read as UTF-8.
 */
export function readCensusCsv(file) {
  const text = new TextDecoder("latin1").decode(fs.readFileSync(file));
  const lines = text.split(/\r?\n/).filter((l) => l.length > 0);
  const header = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row = {};
    header.forEach((h, i) => (row[h] = cells[i]));
    return row;
  });
}
