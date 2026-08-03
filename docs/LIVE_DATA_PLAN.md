# Live government data implementation

The app now searches official federal records on demand without downloading or hosting a local legislative archive.

## Current request flow

```text
Guest question
  → app/api/search/route.ts
  → structured intent parsing (topic, date, status, chamber, party, vote requirement, sort order)
  → GovInfo Search Service (topic and date discovery)
  → Congress.gov API (bill details, summaries, actions, recorded-vote references)
  → Congress.gov House vote endpoints / House Clerk XML fallback
  → U.S. Senate roll-call XML
  → normalized Bill, ChamberVote, and MemberVote objects
  → existing cards and detail pages
```

```text
Guest address
  → app/api/representatives/route.ts
  → Census district match + current House and Senate directories
  → guest selects one federal lawmaker
  → app/api/representative-votes/route.ts
  → Congress.gov House vote lists / Senate vote menus
  → official House Clerk or Senate roll-call XML
  → most recent final-decision records for that lawmaker
```

All upstream calls and API keys remain server-side. GET requests are cached for six hours; search responses are cached at Vercel’s edge for 30 minutes with stale results allowed while refreshing.

## Exact connection points

- `app/api/search/route.ts`: public website endpoint called by the homepage.
- `lib/live-data.ts#searchGovInfo`: GovInfo Search Service query and package-ID normalization.
- `lib/live-data.ts#congressJson`: authenticated Congress.gov API requests.
- `lib/live-data.ts#findFinalPassageVotes`: separates final-passage votes from cloture and other procedural votes.
- `lib/live-data.ts#getHouseVote`: official House vote totals and member positions, with House Clerk XML as fallback.
- `lib/live-data.ts#getSenateVote`: official Senate roll-call XML normalization.
- `lib/live-data.ts#getLiveBill`: combines official records into the app-facing schema.
- `app/api/representative-votes/route.ts`: validates and serves on-demand lawmaker history requests.
- `lib/representative-votes.ts#getRepresentativeVoteHistory`: enumerates the applicable Congress sessions, prioritizes final passage/final resolution, matches the selected member, and normalizes official links.
- `components/representative-voting-history.tsx`: client-side period, topic, keyword, and vote-position filtering.
- `lib/types.ts`: stable UI schema; upstream format changes stay inside the adapter.

## Required Vercel environment variables

```text
CONGRESS_API_KEY
GOVINFO_API_KEY
```

Both can contain the same api.data.gov key. Apply them to Production, Preview, and Development, then redeploy.

## Deliberate first-version limits

- Search defaults to the past five years unless the question supplies another year or time period.
- Vote-constrained searches preflight lightweight action records in ten-record batches, then fully enrich only measures with qualifying final-passage votes. Other constrained searches consider candidates in six-record batches and stop as soon as six qualifying measures are found.
- Queries requesting votes return only measures with an official recorded final-passage roll call and sort by vote date when the guest asks for the newest or most recent results.
- Final-passage roll calls are prioritized. Voice votes correctly appear without individual member positions.
- Congress.gov’s official plain-language summary is used when available; the UI says when one has not yet been published.
- No PDFs, bill text, or bulk datasets are stored by the app.
- Representative histories are intentionally capped at the 24 most recent qualifying records per request. The range control determines the eligible period; it is not presented as an exhaustive career total.

## Next production improvements

1. Add a small managed cache/database only when traffic makes repeated upstream calls inefficient.
2. Add request throttling and monitoring before a high-traffic launch.
3. Expand passage-vote classification for conference reports, concurrence, veto overrides, and unusual vote wording.
4. Add retrieval timestamps and automated comparisons between normalized totals and official published totals.
5. Add cursor-based history pagination if guests need records beyond the 24 most recent qualifying votes.
