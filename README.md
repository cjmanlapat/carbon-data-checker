# Carbon Data Checker

**Check, calculate and prove your carbon data, right in your browser.**

Live app: **https://cjmanlapat.github.io/carbon-data-checker/**

![Carbon Data Checker issues view](docs/issues.webp)

Carbon Data Checker is a free tool for anyone who collects energy, fuel, water, waste and travel data for a carbon footprint. You load a CSV file. The tool finds data problems, converts units, calculates Scope 1, 2 and 3 emissions with official factors, and keeps a record of every check and change, so the final numbers can be explained and traced.

Everything runs in the browser. Your file is never uploaded anywhere.

## What it does

**1. Checks the data**

| Type | What it looks for |
|---|---|
| Errors (row is not counted until fixed) | Missing values · impossible dates like `2026-13` or `2026-02-30` · unknown activities (with a "did you mean" suggestion) · text or negative amounts · commas in the wrong place (like `12,40,0`) · units that don't fit the activity (like litres of electricity) · duplicate rows |
| Warnings (counted, but need a look) | Zero amounts · no evidence reference · values about 3× higher or lower than the usual value for that site · missing months in a series · dates in the future · numbers like `12.400` that might use a dot for thousands |
| Notes | What the tool did for you, like converting 18.9 MWh to 18,900 kWh |

Site names are matched without caring about capital letters or extra spaces, so `Laguna Plant` and `laguna plant` count as the same site.

**2. Calculates emissions**

`kg CO2e = amount (converted to the factor's unit) × emission factor`

It covers 28 activities, including electricity, natural gas, diesel, petrol, LPG, refrigerant leaks, water, waste, flights, rail, bus, taxi, car, hotel stays and homeworking. It also understands 18 units and their common spellings (kWh, MWh, GJ, therms, litres, m³, gallons, kg, tonnes, km, miles and more).

**3. Keeps an audit trail**

- Every fix needs a reason. The change log records the before value, the after value, the reason and the time.
- Warnings can be marked as reviewed with a note.
- Rows can be excluded, for example duplicates, with a reason.
- Factors can be overridden, for example with a supplier-specific factor, with a reason.
- A SHA-256 fingerprint shows exactly which version of the file was checked.

**4. Exports**

- A printable report, which you can save as PDF.
- Results, issue log, change log and corrected data, each as a CSV file.

![Results view](docs/results.webp)

## Emission factors

Each factor shows its source and the factor ID from the official file, so anyone can trace the number.

- **UK Government GHG Conversion Factors for Company Reporting 2026** (DESNZ, flat file revised July 2026). [Source](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026)
- **Philippine DOE National Grid Emission Factor 2019–2021** (simple operating margin, Luzon–Visayas 0.6935 and Mindanao 0.85223 t CO2/MWh), from the Philippine Energy Plan 2023–2050, Vol. III, Table 7. [Source](https://legacy.doe.gov.ph/sites/default/files/pdf/pep/PEP%202023-2050%20Vol.%20III_0.pdf)

Notes:
- Scope 2 is location-based.
- The Philippine grid factors cover CO2 only.
- Flight factors include radiative forcing.
- All factors live in [`assets/js/factors.js`](assets/js/factors.js), so they're easy to update each year.

## File format

```csv
site,period,activity,amount,unit,evidence,notes
Main Office,2026-01,electricity_ph_luzon_visayas,12500,kWh,BILL-2026-01.pdf,
Main Office,2026-01,diesel,200,litres,FUEL-RECEIPT-001.pdf,Generator
```

- `site`, `period` (YYYY-MM), `activity`, `amount` and `unit` are required. `evidence` and `notes` are optional but recommended.
- `activity` can be the ID or the full name from the Factors tab.
- Column names are not case-sensitive. Common alternatives also work, like `month`, `quantity` or `uom`.
- Comma, semicolon and tab-separated files are supported.

Download the [template](data/activity-data-template.csv), or try the [sample data](data/sample-activity-data.csv). The sample has 41 rows with 12 problems planted on purpose.

## Tech

- Plain HTML, CSS and JavaScript, with no framework, no build step and no tracking.
- Hosted on GitHub Pages. Works on phones, tablets and desktops, in light and dark mode.
- The session is saved in your own browser (localStorage) so you can continue later. "Start over" deletes it.

```
index.html
assets/css/app.css
assets/js/factors.js   ← emission factors and units
assets/js/app.js       ← checks, calculations, audit trail, exports
data/                  ← template and sample data
```

To run it locally, serve the folder with any static server, for example `python -m http.server`, and open `http://localhost:8000`.

## Limits

This is a checking and estimating tool, not a certified reporting system or an assurance opinion. Always confirm factors against your reporting framework and boundary, such as the GHG Protocol.

## Author

Built by [CJ Manlapat](https://cjmanlapat.github.io/), Environmental Data Analyst, as a personal project. Licensed under MIT.
