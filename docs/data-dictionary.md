# Data dictionary
`site/data/network.json` schema 1 contains periods and provenance.
| Field | Definition |
|---|---|
| quarter | YYYY Q1–Q4 |
| available | Whether original research CSV exists |
| nodes[].name | Harmonized country/territory name |
| nodes[].region | Reconstructed scope grouping |
| nodes[].g20 | Membership in 19-country G20 |
| nodes[].iso3 | Matched World Bank country code or null |
| nodes[].gdp | Annual nominal GDP divided by 4, USD billions, null if missing |
| edges[] | [debtor node index, creditor node index, observed positive foreign claims in USD millions] |
| provenance | Source URLs, SHA-256 hashes, counts, exclusions, timestamps and coverage |
| con / pr | Min-max normalized centralities |
| conRaw / prRaw | Shared-creditor count / PageRank probability |
| lkl | CON − PageRank after normalization |
| held / owed | Incoming / outgoing edge weights in USD millions |
| distress | Fraction of simulated distress, 0–1 |
| impact | Simulated claims at risk / total network value |
| step | First distress wave, source = 0 |

Missing matrix cells, negative values, aggregate entities and nonzero diagonal values are reported in provenance. Source zeros are not invented zeros. No raw source CSVs are committed.
