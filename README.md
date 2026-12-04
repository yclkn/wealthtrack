# WealthTrack

WealthTrack is a lightweight, offline-first UK personal finance web app (PWA) written in plain HTML, CSS, and JavaScript, with no frameworks and no build step. Everything runs in the browser without a backend.

## Privacy and local data

WealthTrack collects no personal data. There are no accounts, no sign-up, no analytics, and no bank links. It opens blank at £0.00 with zero pre-loaded numbers.

Anything you enter stays in your browser's local storage on your own device, and you can export JSON or CSV backups at any time, or wipe everything with one click.

## What it does

You can track net worth, monthly income and expenses, category budgets, recurring monthly entries, savings pots, and debt payoff. It comes with 4 dark AMOLED themes: Mono, Gold, Emerald, and Sapphire.

Rule-based insights and money Q&A run on your device without sending anything out. If you want to plug in your own Anthropic API key locally, there is an optional setting for that, turned off by default.

## UK 2026/27 tax calculators

The 2026/27 UK tax logic sits separately in `tax-engine.js`, with automated Node unit tests in `tests/tax-engine.test.mjs`. It covers:

- PAYE take-home pay for England, Wales, Northern Ireland, and Scotland, including the £100,000 to £125,140 Personal Allowance taper
- Class 1 Employee National Insurance
- Salary sacrifice, net pay, and relief at source pension options
- Student Loan Plans 1, 2, 4, 5 and Postgraduate repayments, plus a write-off finder
- ISA (£20,000) and Pension (£60,000) allowance bars

## Running it locally

Open `index.html` straight in a browser to use the app. If you want to test service worker caching and offline PWA behaviour, serve the folder locally instead:

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

To run the tax unit tests:

```bash
node --test tests/tax-engine.test.mjs
```

## Project structure

- `index.html`: the web app itself
- `tax-engine.js`: 2026/27 UK tax and student loan logic
- `sw.js`: service worker for offline caching
- `manifest.webmanifest`: PWA manifest
- `privacy.html`: privacy policy
- `tests/tax-engine.test.mjs`: automated Node unit tests for `tax-engine.js`
- `icon.svg` and `icon-*.png`: app icons

## Disclaimer

WealthTrack is an educational personal finance tracker, not regulated financial advice. Always verify your tax position on [GOV.UK](https://www.gov.uk).
