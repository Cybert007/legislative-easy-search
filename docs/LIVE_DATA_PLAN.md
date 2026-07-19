# Live government data connection plan

The interface is deliberately isolated from upstream formats. UI components consume only the `Bill`, `ChamberVote`, and `MemberVote` types in `lib/types.ts`; the current JSON adapter lives in `lib/data-access.ts`.

## 1. Congress.gov API — bills, actions, summaries, subjects

Replace the in-memory implementations of these functions in `lib/data-access.ts`:

- `getAllBills()`
- `getBillById(id)`
- `searchBills(query, filters)`

Add a server-side Congress.gov adapter that maps bill identity, titles, policy area, subjects, summaries, actions, sponsors, related bills, and text-version links into the app-facing `Bill` schema. Never expose the API key in a client component.

Suggested files:

```text
lib/sources/congress-gov.ts
lib/normalizers/congress-bill.ts
```

## 2. House Clerk — House roll calls and members

Add a scheduled ingestion job for official House roll-call XML. Normalize the vote question, result, date, roll number, measure reference, party-at-time-of-vote, and each member position into `ChamberVote` and `MemberVote`.

Suggested files:

```text
lib/sources/house-clerk.ts
lib/normalizers/house-vote.ts
```

Join a vote to a bill with Congress, session, chamber, roll number, and the official measure reference. Retain procedural votes, but mark them separately and prioritize final passage in search results.

## 3. U.S. Senate — Senate roll calls and members

Add a scheduled ingestion job for Senate roll-call XML. Normalize question, result, required threshold, date, measure reference, and each senator’s position. Preserve Independent members as their recorded party at the time of the vote.

Suggested files:

```text
lib/sources/senate.ts
lib/normalizers/senate-vote.ts
```

## 4. GovInfo — official text and public-law documents

Use GovInfo to resolve official bill versions, bill-status XML, enrolled text, public-law citations, and durable document links. This should enrich existing `Bill` rows rather than drive user searches directly.

Suggested file:

```text
lib/sources/govinfo.ts
```

## 5. Search service

The current token scorer in `searchBills()` is intentionally simple. When live data is available, move retrieval to a server endpoint or database query that combines:

- official subjects and policy areas
- title and summary full-text matching
- bill-text section matches
- agency and committee references
- semantic similarity
- date/status/vote availability filters

The question interpreter may propose search terms and filters, but vote totals and member positions must always come from normalized official records.

## 6. Representative finder

Replace `components/representatives-tool.tsx` mock results with an official address-to-district lookup and current congressional member directory. A full street address is more reliable than ZIP alone because ZIP codes can cross congressional districts. Keep this utility secondary to legislative search.

## 7. Production safeguards

- Store source URL, retrieval timestamp, upstream identifier, and payload checksum on every normalized record.
- Make ingestion idempotent and retain party affiliation as of the vote date.
- Distinguish final passage, amendments, cloture, procedural motions, veto overrides, and voice votes.
- Display “individual votes were not recorded” for voice and division votes.
- Add correction history and a visible last-updated timestamp before public launch.
- Compare normalized party totals with official published totals and reject mismatches before publishing.
