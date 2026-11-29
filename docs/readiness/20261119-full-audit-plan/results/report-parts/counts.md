## Counts

These are counts of recorded findings, not of distinct defects: a defect found by both readers of the critical tier, by a cross audit and by the delta appears once per record. The critical-and-high section groups the highs into distinct issues. Reconciliation sections of the critical tier re-graded some findings (for example F-MCO-02-001 and F-GOV-01-001 were raised to high); the tables below use the severity written in each finding record, so they understate those raises. The list of every finding is [index/all-findings-raw.tsv](index/all-findings-raw.tsv).

### By source and severity

| Source | critical | high | medium | low | info | total |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| line pass, first read | 0 | 14 | 244 | 1126 | 359 | 1743 |
| second reads (critical tier) | 0 | 22 | 115 | 376 | 129 | 642 |
| cross-cutting audits | 0 | 9 | 45 | 68 | 21 | 143 |
| delta (changes since the pin) | 0 | 0 | 5 | 87 | 17 | 109 |
| dynamic checks and mutation | 0 | 0 | 31 | 11 | 4 | 46 |
| document slices (consolidated into package files) | 0 | 3 | 42 | 143 | 24 | 212 |
| **Total, excluding the document slices** | 0 | 45 | 440 | 1668 | 530 | 2683 |

### By aspect (first aspect named; excludes the document slices)

| Aspect (first named) | findings |
| --- | ---: |
| tests | 346 |
| documentation truth | 314 |
| correctness | 291 |
| truth of comments | 259 |
| documents | 144 |
| failure | 102 |
| inputs | 92 |
| authorization | 78 |
| data | 74 |
| money | 59 |
| concurrency | 53 |
| dead code | 47 |
| dead | 32 |
| test coverage | 31 |
| change control | 27 |
| x16 observability | 26 |
| x01 access control | 23 |
| x17 documentation truth | 22 |
| x12 tests | 22 |
| x09 concurrency | 20 |
| privacy | 19 |
| payments | 18 |
| failure visibility | 18 |
| accessibility | 18 |
| x10 input handling | 16 |
