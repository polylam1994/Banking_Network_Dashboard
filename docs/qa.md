# Quality assurance

## Dataset checks
The historical snapshot contains 58 available quarters, 231 distinct country/territory labels and 125,994 positive directed edge observations. It records 1,031 missing GDP country-quarter values and excludes 735 non-country GDP observations, 12 negative matrix cells, 16,926 aggregate cells and 417 identical alias cells. See [provenance](../data/provenance.json) for source checksums and detailed counts.

## Automated tests
- Python ETL tests: row ordering, alias mapping, aggregate exclusion, negative/missing values and duplicate handling.
- JavaScript engine tests: CON, edge orientation, PageRank conservation, normalization, classification, DebtRank, density/SCC, weighted betweenness, scope selection and worked centrality examples.
- Chromium browser tests: data loading, metric controls, draggable networks, directional highlighting, time-series slider, comparisons, simulation, methodology and technology stack, mobile layout and browser errors.
- Public release verification: compare the seven served application and data files byte for byte, then run the browser suite against the HTTPS site.

Current release results are recorded in [GitHub Actions](https://github.com/polylam1994/Banking_Network_Dashboard/actions). The tests do not constitute independent validation of the financial model or data sources.

## Limitations
Official BIS reconciliation, exhaustive control combinations, cross-browser coverage beyond Chromium and a complete accessibility audit remain outside the verified scope. The original archive lacks 2015 Q3 and Q4. The source data repository has no declared license.
