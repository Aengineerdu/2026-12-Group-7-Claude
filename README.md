# Hughes-7 Warehouse Phasing Simulator

**Undergraduate Student Project - NOT Reality.** An academic exercise based on a Fall 2026 student design proposal (Design Team Group 7, Drexel University) for a phased warehouse at 1200 John Galt Way, Florence Township, NJ. Not an official or affiliated real-world project. No personally identifiable information (PII) was supplied, available or used.

## Features
- **Financial phasing tab:** 60-year discounted cash flow for a no-build baseline and three alternatives (A: Phase 1 only, 8,361 m² (90,000 SF); B: full 33,445 m² (360,000 SF) build now; C: two-phase). NPV, simple and discounted payback, lifecycle cost, ROI and the rent needed for a 10-year payback.
- **Traffic impact tab:** ITE Land Use 150 trip generation and peak-hour increase at Daniels Way for each alternative.
- **Stormwater tab:** TR-55 curve-number runoff, peak discharge and detention storage for the N.J.A.C. 7:8 peak-rate standard (current and projected 2-, 10-, 100-yr storms) for a no-BMP baseline and all-surface, all-underground and hybrid storage. Soil, drainage-area and storage-geometry inputs are flagged [DATA MISSING].
- Sliders with SI units first (US customary in parentheses), report defaults shown, and a Reset to report values button.
- Compare All Alternatives: weighted scoring with adjustable stakeholder weights, best/worst highlighting and CSV export.
- Welcome page with a USGS topographic map and a 1 km square around the approximate site.
- Phase 1 reproduces the report: simple payback 13.1 yr, discounted payback 20.2 yr, NPV $8.21M, lifecycle cost $18.48M, ROI 307.3 %.

## Local preview
Open `index.html` in any modern browser. No server, build step or internet connection is needed.

## GitHub Pages
1. Push this folder to a GitHub repository.
2. Settings > Pages > Build and deployment > Deploy from a branch > `main` / `(root)` > Save.
3. The site appears at `https://<account>.github.io/<repository>/` after a minute or two.

Live URL: pending.

## Files
`index.html` (Welcome), `simulator.html` + `sim.js` + `styles.css` (Simulator), `methodology.html` (Methodology & Validation), `credits.html` (Credits & Provenance), `topo-map-1km.png` (USGS The National Map, public domain), `LICENSE`.

## Credits and AI provenance
- Concept & faculty direction: Drexel University (Faculty Consultant).
- Source proposal: Design Team Group 7 (team name only).
- Simulation modeling, UI & code: Claude Code (model ID `claude-opus-5-5`), an AI system by Anthropic, directed and reviewed by a human.
- Base map: USGS The National Map; elevation: USGS EPQS; road geometry: © OpenStreetMap contributors (ODbL).

Code is released under the MIT License (see `LICENSE`).

Built by Claude Code, 2026-12-17.
