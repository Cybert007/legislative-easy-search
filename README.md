# Congress, Clearly — legislative intelligence MVP

A clean, non-partisan prototype for searching federal legislation in plain English, reviewing chamber outcomes, comparing party vote totals, and filtering individual roll-call records.

> **Important:** the six seeded bills, lawmakers, summaries, and vote totals are demonstration data. They are intentionally labeled throughout the interface and must not be presented as official claims.

## What is included

- Search-first responsive homepage with four example questions
- Topic relevance search against titles, summaries, bill numbers, and subject tags
- Bill result cards with status, House/Senate outcomes, party totals, and dates
- Search filters for chamber, party, state, vote position, date range, and bill status
- Detail pages with a legislative timeline, chamber votes, source links, and a searchable/filterable lawmaker table
- Secondary ZIP-code representative finder with clearly marked mock results
- Loading-safe, empty, not-found, and disabled-control states
- Typed mock-data schema and a data-access boundary for replacing JSON with live sources

## Run locally

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Production check:

```bash
npm run build
```

## Project structure

```text
app/                       Routes, metadata, and global styling
components/                Reusable search, card, vote, table, header, and footer UI
data/bills.json            Six demonstration bill records
lib/types.ts               Canonical app-facing data schema
lib/data-access.ts         Search and retrieval boundary
docs/LIVE_DATA_PLAN.md     Exact live government-data connection points
```

## Squarespace + Vercel hosting

Squarespace cannot execute a Next.js application directly. The clean production arrangement is:

1. Keep the public marketing pages at `www.wewanttransparency.com` in Squarespace.
2. Deploy this standard Next.js app to Vercel.
3. Add `search.wewanttransparency.com` in Vercel’s project domain settings.
4. Add the CNAME value Vercel supplies to the domain’s DNS settings.
5. Link the main Squarespace search button and navigation to that branded subdomain.

Visitors remain inside the same brand and domain family, while the search app retains the routing and data capabilities it needs. An iframe inside Squarespace is possible, but a branded subdomain is more accessible, responsive, and search-engine friendly.

## Other deployment options

The code is compatible with a normal Next.js deployment workflow. Vercel is the simplest option, but the UI and data layer do not depend on it. Keep all government API keys and scheduled ingestion jobs outside Squarespace.

## Data schema

`Bill` is the primary record. It contains:

- identity: bill ID, number, Congress, titles, topics
- explanation: plain-English summary and relevant dates
- state: normalized status and status label
- timeline: labeled steps with complete/current/failed/pending states
- votes: optional House and Senate final-passage vote objects
- party totals: yes, no, and not-voting counts by party at the time of the vote
- member votes: lawmaker, party, state, chamber, district, and position
- sources: official-record links

See `lib/types.ts` for the exact TypeScript interfaces and `data/bills.json` for complete examples.

## Trust and accessibility choices

- No party uses a team color; vote meaning is conveyed with labels and neutral contrast.
- Vote cards identify the chamber, result, question, total, and party breakdown.
- Source links open the corresponding official government resource.
- “No” is not interpreted as motive or converted into an issue score.
- Form controls have labels, keyboard focus styles, touch-friendly targets, and reduced-motion support.
