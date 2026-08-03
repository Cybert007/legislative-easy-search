"use client";

import { useEffect, useMemo, useState } from "react";
import type { RepresentativeVoteHistory } from "@/lib/representative-votes";
import type { RepresentativeContact } from "@/lib/representatives";
import type { VotePosition } from "@/lib/types";

type PositionFilter = "all" | VotePosition;

export function RepresentativeVotingHistory({
  representative,
  onClose,
}: {
  representative: RepresentativeContact;
  onClose: () => void;
}) {
  const [years, setYears] = useState<1 | 3 | 5>(3);
  const [history, setHistory] = useState<RepresentativeVoteHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("all");
  const [position, setPosition] = useState<PositionFilter>("all");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    fetch("/api/representative-votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        representative: {
          id: representative.id,
          role: representative.role,
          name: representative.name,
          lastName: representative.lastName,
          state: representative.state,
        },
        years,
      }),
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json() as RepresentativeVoteHistory & { error?: string };
        if (!response.ok) throw new Error(data.error || "The voting record could not be loaded.");
        return data;
      })
      .then(setHistory)
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setError(requestError instanceof Error ? requestError.message : "The voting record could not be loaded.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [representative.id, representative.lastName, representative.name, representative.role, representative.state, retryCount, years]);

  function selectYears(value: 1 | 3 | 5) {
    if (value === years) return;
    setTopic("all");
    setLoading(true);
    setError("");
    setHistory(null);
    setYears(value);
  }

  function retry() {
    setLoading(true);
    setError("");
    setHistory(null);
    setRetryCount((count) => count + 1);
  }

  const topics = useMemo(() => (
    Array.from(new Set(history?.votes.map((vote) => vote.topic) ?? [])).sort()
  ), [history]);

  const filteredVotes = useMemo(() => {
    const search = query.trim().toLowerCase();
    return (history?.votes ?? []).filter((vote) => {
      const matchesSearch = !search || `${vote.billNumber} ${vote.title} ${vote.question}`.toLowerCase().includes(search);
      return matchesSearch
        && (topic === "all" || vote.topic === topic)
        && (position === "all" || vote.position === position);
    });
  }, [history, position, query, topic]);

  const totals = useMemo(() => (history?.votes ?? []).reduce((summary, vote) => {
    if (vote.position === "Yes") summary.yes += 1;
    else if (vote.position === "No") summary.no += 1;
    else if (vote.position === "Present") summary.present += 1;
    else summary.notVoting += 1;
    return summary;
  }, { yes: 0, no: 0, present: 0, notVoting: 0 }), [history]);

  return (
    <section className="representative-history" aria-labelledby="representative-history-title">
      <div className="representative-history-heading">
        <div>
          <p className="eyebrow">Official voting record</p>
          <h2 id="representative-history-title">{representative.name}</h2>
          <p>{representative.role} · {representative.party} · {representative.districtLabel}</p>
        </div>
        <button className="history-close" type="button" onClick={onClose} aria-label="Close voting record">Close ×</button>
      </div>

      <div className="history-period" aria-label="Voting history period">
        <span>Period</span>
        {([1, 3, 5] as const).map((value) => (
          <button
            key={value}
            type="button"
            className={years === value ? "active" : ""}
            aria-pressed={years === value}
            onClick={() => selectYears(value)}
          >
            Past {value} {value === 1 ? "year" : "years"}
          </button>
        ))}
      </div>

      {loading && (
        <div className="history-loading" role="status">
          <span aria-hidden="true" />
          <div><strong>Loading official roll calls…</strong><small>The first request may take several seconds while records are checked.</small></div>
        </div>
      )}

      {!loading && error && (
        <div className="history-error" role="alert">
          <strong>Voting history is temporarily unavailable.</strong>
          <span>{error}</span>
          <button type="button" onClick={retry}>Try again</button>
        </div>
      )}

      {!loading && history && (
        <>
          <div className="history-summary" aria-label="Vote position summary">
            <div><span>Yes</span><strong>{totals.yes}</strong></div>
            <div><span>No</span><strong>{totals.no}</strong></div>
            <div><span>Present</span><strong>{totals.present}</strong></div>
            <div><span>Not voting</span><strong>{totals.notVoting}</strong></div>
          </div>

          <div className="history-filters">
            <label className="history-search">
              <span>Search these votes</span>
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Topic, bill number, or keyword" />
            </label>
            <label>
              <span>Topic</span>
              <select value={topic} onChange={(event) => setTopic(event.target.value)}>
                <option value="all">All topics</option>
                {topics.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span>Position</span>
              <select value={position} onChange={(event) => setPosition(event.target.value as PositionFilter)}>
                <option value="all">Any position</option>
                <option value="Yes">Yes</option>
                <option value="No">No</option>
                <option value="Present">Present</option>
                <option value="Not voting">Not voting</option>
              </select>
            </label>
          </div>

          <div className="history-result-line">
            <span>Showing {filteredVotes.length} of {history.votes.length} recent final-decision votes</span>
            <span>{history.chamber} · Updated from official records</span>
          </div>

          {filteredVotes.length > 0 ? (
            <div className="history-vote-list">
              {filteredVotes.map((vote) => (
                <article key={vote.id} className="history-vote-card">
                  <div className="history-vote-position">
                    <span className={`vote-position vote-${vote.position.toLowerCase().replace(" ", "-")}`}>{vote.position}</span>
                    <time dateTime={vote.date}>{formatDate(vote.date)}</time>
                  </div>
                  <div className="history-vote-copy">
                    <div><span>{vote.billNumber || "Recorded vote"}</span><span>{vote.topic}</span><span>Roll call {vote.rollNumber}</span></div>
                    <h3>{vote.title}</h3>
                    <p>{vote.question} · <strong>{vote.result}</strong> · Chamber total {vote.yes}–{vote.no}</p>
                  </div>
                  <div className="history-vote-links">
                    {vote.billUrl && <a href={vote.billUrl} target="_blank" rel="noreferrer">Read the bill ↗</a>}
                    <a href={vote.sourceUrl} target="_blank" rel="noreferrer">Official roll call ↗</a>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="history-empty">No votes match those filters. Try a broader topic or position.</div>
          )}

          <aside className="history-method-note">
            <span aria-hidden="true">i</span>
            <p><strong>What this shows</strong> Up to {history.limit} of the most recent official final-passage or final-resolution roll calls within the selected period. It reports the record without scoring or interpreting a lawmaker’s motivation. A newer member may not have served for the entire period.</p>
          </aside>
        </>
      )}
    </section>
  );
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${value}T00:00:00Z`));
}
