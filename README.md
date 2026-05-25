# Singapore Housing Guidance Engine

A static Singapore housing guidance prototype focused on traceable policy data, eligibility logic, loan comparison, refinance planning, checklisting, glossary lookup, and official-source metadata.

## Open Locally

You can use the site without installing anything:

1. Open `index.html` in Chrome.
2. Use the scenario controls at the top.
3. Switch between `Guide`, `Loans`, `Checklist`, `Glossary`, and `Sources`.

The direct HTML file works because the browser data bundle is already generated at `src/policy-data.js`.

## Optional Local Server

If you prefer serving it locally:

```bash
npm run start
```

Then open:

```text
http://127.0.0.1:4173
```

## Update Policy Data

Policy sources live in:

- `data/source-registry.json`
- `data/facts.json`
- `data/rules.json`

After changing any of those files, regenerate the browser bundle:

```bash
npm run build:data
```

Then run:

```bash
npm test
```

## Trust Model

Every surfaced guidance item should link back to:

- official source metadata,
- a last-checked timestamp,
- page/source updated date where available,
- a confidence/status label,
- caveats for HDB, CPF, IRAS, MAS, bank, or valuation assessment.

This project is general guidance only. It is not legal, financial, tax, valuation, or lending advice.
