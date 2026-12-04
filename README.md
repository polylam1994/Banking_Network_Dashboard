# Global Banking Network Risk Dashboard

An interactive, historical research application for cross-border banking exposures, network influence and simulated distress. Designed for GitHub Pages, without a paid backend or API keys.

**Interactive dashboard:** [Open the dashboard](https://polylam1994.github.io/Banking_Network_Dashboard/)

[Automated validation](https://github.com/polylam1994/Banking_Network_Dashboard/actions) · [Dataset provenance](data/provenance.json)

## Data
- [Research matrices](https://github.com/AdamSzava/BISNetworkData), pinned commit ee4942f580c8ac70e4d09663167d8d19eac7df6c. The source inventory contains 58 quarterly files from 2001 Q1 through 2015 Q2; the final two quarters are unavailable, never imputed.
- [BIS Consolidated Banking Statistics](https://data.bis.org/topics/CBS/data), immediate-borrower foreign claims, USD millions. Source orientation is debtor to creditor.
- [World Bank GDP](https://data.worldbank.org/indicator/NY.GDP.MKTP.CD), nominal annual USD divided by four; country metadata supplies regional groupings. Missing GDP is null.
- Bonato, Palan & Szava (2025), [Leaders in the Global Banking Network](https://doi.org/10.1371/journal.pone.0335506).

The data repository has no explicit license; original numerical observations and derived data remain attributed to the BIS/research authors. Consult their terms and World Bank [terms](https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets) before redistribution.

## Measured dataset
The 3 December 2026 acquisition run successfully parsed and validated 58 quarters, 125,994 positive directed exposure observations and 231 distinct harmonized country/territory labels. It recorded 1,031 missing country-quarter GDP values and excluded 735 non-country GDP records. See the [dataset provenance](data/provenance.json) and [quality assurance](docs/qa.md) documentation. These counts concern source observations, not unique bilateral relationships.

## Features
Draggable force-directed exposure and contagion networks with blue incoming / orange outgoing arrows, configurable Top N scope, network overview, country comparison, scope filtering, CON, PageRank, LKL, directed weighted betweenness, SCC path statistics, HHI-based diversification, DebtRank stress testing, CSV downloads, and data provenance. See [methodology](docs/methodology.md) and [dictionary](docs/data-dictionary.md).

## Technology stack
The dashboard's **05 Technology Stack** tab maps its actual data engineering, browser analytics, visualization, testing and hosting technologies to the implementation files. Python standard library handles acquisition and validation; HTML/CSS/vanilla JavaScript and SVG power the frontend and network algorithms; JSON stores data; Node.js and Playwright run tests; GitHub Actions and GitHub Pages support verification and hosting.

## Architecture

```mermaid
flowchart LR
 A[Research BIS CSVs] --> C[Python acquisition and validation]
 B[World Bank API] --> C
 C --> D[Validated JSON + provenance]
 D --> E[GitHub Pages]
 E --> F[Browser graph analytics and charts]
 F --> G[CSV result export]
```

## Local use
Python 3.11+ and Node 20+ recommended. The checked-in dataset is ready to use without downloading source files.
```bash
python -m unittest discover -s tests
npm test
python -m http.server 8000
```
Visit http://localhost:8000. No synthetic fallback. The ETL fails on download, structural or schema errors; missing cells and negative claims are counted and excluded from the positive-edge graph.

## Deployment
GitHub Pages serves the main branch root. In Settings → Pages, select **Deploy from a branch**, branch **main**, folder **/ (root)**. The validation workflow runs Python and JavaScript unit tests, checks dataset consistency and runs Chromium browser tests. After Pages publishes a release, run **Verify public dashboard** from the Actions tab to compare all seven deployed assets byte for byte and exercise the HTTPS application. Optional historical re-acquisition runs separately without replacing the checked-in dataset. See [QA](docs/qa.md).

## Interactive controls
Choose Top N under Network scope and enter any whole number from 1 to the largest observed quarterly country count. Each quarter selects up to N countries ranked by total held + owed. Network overview reports Top 5 lender concentration and displays up to 30 ranked countries without separate controls. Country evolution shares the scope control, supports one main country plus up to ten comparison countries via independent checkboxes, and supports continuous quarter-slider dragging, with charts and metrics updated without replacing the slider. DebtRank still runs on all observed countries. Drag either network's nodes to rearrange a loosely coupled spring/repulsion layout; connected nodes respond gently without tightly following the dragged node. Click a node to reveal all incoming (blue) and outgoing (orange) links, including links outside the initial strongest 180; click empty canvas or press Escape to clear selection. Reset layout restores the initial arrangement. Arrow direction is debtor to creditor (or distress transmission). All scoped/affected nodes are available; labels are reduced on dense networks. Moving or selecting nodes never changes financial calculations.

## Limitations
Country-level consolidated claims conceal bank heterogeneity; book values are not market values. Source zeros may encode unavailable reporting, so absence of a positive edge is not proof of zero exposure. The GDP mapping is independently reconstructed, not the original curated 195-row file. Top scopes use total incident claims and geographic scopes use disclosed groupings. The original classification rule leaves a gap; the dashboard labels it Intermediate rather than incorrectly claiming it is Balanced. The simplified DebtRank impact uses claims held, not equity. Scenario output is not predicted default probability or an equity-loss estimate. No machine learning model was specified or added.

## License
Original software and documentation are MIT-licensed; third-party data are not relicensed. See [LICENSE](LICENSE) and source attribution above.
