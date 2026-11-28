/**
 * Copies MapLibre's worker bundle into public/maplibre/.
 *
 * MapLibre builds its worker URL from `import.meta.url` and expects
 * `maplibre-gl-worker.mjs` to sit next to the main bundle. Under Turbopack
 * `import.meta.url` points into /_next/static/chunks/, where that file does not exist,
 * so the dev server answers with the HTML app shell. The module worker then dies on a
 * MIME-type error — and MapLibre's own catch only handles "module workers unsupported",
 * so nothing is logged and nothing ever recovers.
 *
 * The visible symptom is a map that looks alive (background colour, controls,
 * attribution) but never loads a single tile, and never renders GeoJSON overlays either,
 * because those are parsed in the same worker.
 *
 * Serving the worker from a stable public path and pointing `setWorkerUrl` at it sidesteps
 * bundler URL rewriting entirely. Both files are needed: the worker imports the shared
 * chunk by relative path, so they must land in the same directory.
 *
 * Runs automatically before `dev` and `build`, so it can never drift from the installed
 * version of the package.
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const DIST = path.join(path.dirname(require.resolve("maplibre-gl/package.json")), "dist");
const DEST = path.join(process.cwd(), "public", "maplibre");
const FILES = ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"];

fs.mkdirSync(DEST, { recursive: true });

for (const file of FILES) {
  const from = path.join(DIST, file);
  if (!fs.existsSync(from)) {
    throw new Error(
      `${file} is missing from maplibre-gl's dist. The package layout changed — ` +
        `check whether components/MapCanvas.tsx still needs setWorkerUrl().`,
    );
  }
  fs.copyFileSync(from, path.join(DEST, file));
}

const version = require("maplibre-gl/package.json").version;
console.log(`maplibre worker ${version} -> public/maplibre/`);
