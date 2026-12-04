# Provenance

The reproducible Python pipeline downloads the pinned BIS research files and World Bank GDP and country metadata. The validated snapshot is checked in as [network.json](../data/network.json) and [provenance.json](../data/provenance.json). The latter records source URLs, SHA-256 checksums, coverage, excluded cells and missing observations.

The original research archive covers 58 quarters from 2001 Q1 to 2015 Q2. 2015 Q3 and Q4 are absent and are not imputed. The research repository has no declared data license. The observations have not been independently reconciled against the official BIS portal. Optional acquisition can be reproduced through scripts/acquire.py; routine tests use the checked-in snapshot.
