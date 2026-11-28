import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Fully static site: `npm run build` writes plain files to out/ for GitHub Pages.
  output: "export",
  // Emit nyc/index.html rather than nyc.html. Pages checks a nyc/ folder first, and
  // the export creates one for its payload files, so nyc.html would never be served.
  trailingSlash: true,
};

export default nextConfig;
