# Singapore Housing Guidance IA

This MVP separates source metadata, factual claims, and rules:

- `data/source-registry.json` records official sources, page update dates where available, and our last-checked timestamp.
- `data/facts.json` records individual claims, each linked to source IDs and caveats.
- `data/rules.json` maps user profile signals to guided outcomes. Rules reference facts instead of embedding policy text directly.
- `src/engine.js` evaluates a profile and returns matched steps with facts, sources, caveats, status labels, and trust metadata.

## First Journey Domains

- HDB orientation: HFE, BTO, SBF, open booking, resale, housing loan, singles route.
- CPF orientation: CPF OA use for eligible housing payments and downpayment planning.
- Tax/cost orientation: BSD and ABSD as early cost checks.
- Valuation/market orientation: official HDB resale dataset and URA private/EC market data.

## Content Rule

No surfaced guidance should ship unless it can trace to:

- at least one official source ID,
- a `lastCheckedByUs` timestamp,
- a page/source updated date where available,
- a status label,
- a caveat for HDB/CPF/IRAS/bank/valuation assessment.

## Gaps Deliberately Left for Review

- Detailed grant amount tables.
- Mature/non-mature and Standard/Plus/Prime project classification rules by launch.
- Full MAS LTV/TDSR/MSR source encoding from official notices; the current MAS placeholder is marked `manual review needed`.
- Full HDB loan vs bank loan computation.
- HDB resale transaction lookup integration beyond the data.gov.sg dataset.
- URA authenticated API token handling.
