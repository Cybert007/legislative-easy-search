"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Bill, Chamber, Party, VotePosition } from "@/lib/types";
import { VoteSummary } from "./vote-summary";

export function BillDetail({ bill, isLive = false }: { bill: Bill; isLive?: boolean }) {
  const [search, setSearch] = useState("");
  const [chamber, setChamber] = useState<"all" | Chamber>("all");
  const [party, setParty] = useState<"all" | Party>("all");
  const [state, setState] = useState("all");
  const [position, setPosition] = useState<"all" | VotePosition>("all");

  const states = useMemo(
    () => Array.from(new Set(bill.memberVotes.map((vote) => vote.state))).sort(),
    [bill.memberVotes],
  );

  const votes = useMemo(() => bill.memberVotes.filter((vote) => {
    const matchesSearch = !search.trim() || vote.name.toLowerCase().includes(search.trim().toLowerCase());
    return matchesSearch
      && (chamber === "all" || vote.chamber === chamber)
      && (party === "all" || vote.party === party)
      && (state === "all" || vote.state === state)
      && (position === "all" || vote.position === position);
  }), [bill.memberVotes, chamber, party, position, search, state]);

  return (
    <main className="detail-page">
      <section className="detail-hero">
        <div className="shell detail-hero-inner">
          <Link className="back-link" href="/">← Back to search</Link>
          <div className="demo-note detail-demo"><strong>{isLive ? "Official public record" : "Local preview data"}</strong><span>{isLive ? "Sources are linked directly from Congress.gov, the House Clerk, the U.S. Senate, and GovInfo where available." : "This record is illustrative and not an official legislative claim."}</span></div>
          <div className="detail-title-row">
            <div>
              <div className="bill-meta">
                <span className={`status-pill status-${bill.status}`}>{bill.statusLabel}</span>
                <span>{bill.number}</span>
                <span>{bill.congress}th Congress</span>
              </div>
              <h1>{bill.title}</h1>
              <p>{bill.summary}</p>
            </div>
            <div className="detail-actions">
              {bill.sources.map((source) => (
                <a key={source.label} href={source.url} target="_blank" rel="noreferrer">
                  {source.label} <span aria-hidden="true">↗</span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="shell detail-content">
        <section className="detail-section" aria-labelledby="timeline-title">
          <div className="section-heading">
            <div><p className="eyebrow">Legislative path</p><h2 id="timeline-title">Where the measure went</h2></div>
            <span>Last action {formatDate(bill.lastActionDate)}</span>
          </div>
          <ol className="timeline">
            {bill.timeline.map((step, index) => (
              <li className={`timeline-${step.state}`} key={`${step.label}-${step.date}`}>
                <span className="timeline-dot">{step.state === "complete" ? "✓" : step.state === "failed" ? "×" : index + 1}</span>
                <strong>{step.label}</strong>
                <small>{step.date}</small>
              </li>
            ))}
          </ol>
        </section>

        <section className="detail-section" aria-labelledby="outcomes-title">
          <div className="section-heading">
            <div><p className="eyebrow">Recorded outcomes</p><h2 id="outcomes-title">Chamber votes</h2></div>
            <span>Final passage votes are prioritized</span>
          </div>
          <div className="chamber-grid detail-votes">
            <VoteSummary vote={bill.houseVote} />
            <VoteSummary vote={bill.senateVote} />
          </div>
        </section>

        <section className="detail-section" aria-labelledby="member-votes-title">
          <div className="section-heading table-heading">
            <div>
              <p className="eyebrow">Individual roll call</p>
              <h2 id="member-votes-title">How lawmakers voted</h2>
              <p>Showing {votes.length} of {bill.memberVotes.length} {isLive ? "official roll-call records" : "demonstration records"}.</p>
            </div>
            <label className="member-search">
              <span className="sr-only">Search lawmakers</span>
              <input placeholder="Search a lawmaker" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="table-filters">
            <CompactSelect label="Chamber" value={chamber} setValue={(value) => setChamber(value as "all" | Chamber)} options={[["all", "All chambers"], ["House", "House"], ["Senate", "Senate"]]} />
            <CompactSelect label="Party" value={party} setValue={(value) => setParty(value as "all" | Party)} options={[["all", "All parties"], ["Democratic", "Democratic"], ["Republican", "Republican"], ["Independent", "Independent"], ["Other", "Other"]]} />
            <CompactSelect label="State" value={state} setValue={setState} options={[["all", "All states"], ...states.map((item) => [item, item] as [string, string])]} />
            <CompactSelect label="Position" value={position} setValue={(value) => setPosition(value as "all" | VotePosition)} options={[["all", "Any position"], ["Yes", "Yes"], ["No", "No"], ["Present", "Present"], ["Not voting", "Not voting"]]} />
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Lawmaker</th><th>Party</th><th>State</th><th>Chamber</th><th>Vote</th></tr></thead>
              <tbody>
                {votes.map((vote) => (
                  <tr key={`${vote.id}-${vote.chamber}`}>
                    <td><strong>{vote.name}</strong><small>{vote.chamber === "House" ? `${vote.state}-${vote.district}` : vote.state}</small></td>
                    <td>{vote.party}</td>
                    <td>{vote.state}</td>
                    <td>{vote.chamber}</td>
                    <td><span className={`vote-position vote-${vote.position.toLowerCase().replace(" ", "-")}`}>{vote.position}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {votes.length === 0 && <div className="table-empty">No individual votes match those filters.</div>}
          </div>
        </section>

        <aside className="records-note">
          <div><span aria-hidden="true">i</span><p><strong>How to read this record</strong> A “no” vote reports a position on this specific roll call. It does not explain a lawmaker’s motivation or rate their position on the issue.</p></div>
          <Link href="/representatives">Find and contact your representatives →</Link>
        </aside>
      </div>
    </main>
  );
}

function CompactSelect({ label, value, setValue, options }: { label: string; value: string; setValue: (value: string) => void; options: [string, string][] }) {
  return <label><span className="sr-only">{label}</span><select aria-label={label} value={value} onChange={(event) => setValue(event.target.value)}>{options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}</select></label>;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(value));
}
