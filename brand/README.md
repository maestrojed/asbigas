# As Big As brand kit

- `AsBigAs-Brand-Guidelines.pdf`: logo use, colour, type, graphic elements, voice and tone.
- `logo/svg/`: vector logos with lettering converted to outlines (no font needed). Use for print and merch.
- `logo/png/`: the same logos as 2048px transparent PNGs.

| File | What it is |
| --- | --- |
| `asbigas-primary-*` | The logo: starburst with AS / BIG / AS! inside |
| `asbigas-mark-*` | The starburst with "!", without the name |
| `asbigas-horizontal-*` | Mark + AS BIG AS wordmark, for wide spaces |
| `asbigas-app-icon` | Flat icon, for 16–64px only |

Colourways: `color` (light backgrounds), `color-dark` (dark backgrounds), `black` and `white` (one colour, lettering knocked out).

## Rebuilding

    npm run build:brand

This regenerates the logos and `source/guidelines.html` (from `scripts/brand/`), then prints the PDF with Chrome.
