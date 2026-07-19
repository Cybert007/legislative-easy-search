"use client";

import { FormEvent, useMemo, useState } from "react";
import type { Bill, BillSearchFilters, BillStatus, Chamber, Party, VotePosition } from "@/lib/types";
import { searchBills } from "@/lib/data-access";
import { BillCard } from "./bill-card";

const examples = [
  "Veterans healthcare in the past five years",
  "Bills about childcare",
  "Recent artificial intelligence votes",
  "Education legislation",
];

const initialFilters: BillSearchFilters = {
  chamber: "all",
  party: "all",
  state: "all",
  position: "all",
  status: "all",
  dateRange: "all",
};

export function SearchApp({ bills }: { bills: Bill[] }) {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [filters, setFilters] = useState<BillSearchFilters>(initialFilters);
  const [hasSearched, setHasSearched] = useState(false);

  const states = useMemo(
    () => Array.from(new Set(bills.flatMap((bill) => bill.memberVotes.map((vote) => vote.state)))).sort(),
    [bills],
  );

  const results = useMemo(
    () => searchBills(submittedQuery, filters),
    [submittedQuery, filters],
  );

  function submitSearch(event?: FormEvent) {
    event?.preventDefault();
    const clean = query.trim();
    if (!clean) return;
    setSubmittedQuery(clean);
    setHasSearched(true);
    window.setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  function runExample(example: string) {
    setQuery(example);
    setSubmittedQuery(example);
    setHasSearched(true);
    window.setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);
  }

  function showAll() {
    setQuery("Federal legislation with recorded votes");
    setSubmittedQuery("");
    setHasSearched(true);
  }

  function updateFilter<K extends keyof BillSearchFilters>(key: K, value: BillSearchFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  return (
    <main>
      <section className={`hero ${hasSearched ? "hero-compact" : ""}`}>
        <div className="hero-orbit" aria-hidden="true" />
        <div className="shell hero-inner">
          <div className="trust-label"><span /> Non-partisan legislative search</div>
          <h1>See what Congress did.<br />See how they voted.</h1>
          <p className="hero-copy">
            Ask about an issue in plain English. Follow the measure through the House and Senate, then see every recorded vote.
          </p>
          <form className="search-form" onSubmit={submitSearch}>
            <label htmlFor="legislative-search">What do you want to know about?</label>
            <div className="search-row">
              <input
                id="legislative-search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="What policies passed on veterans issues?"
                autoComplete="off"
              />
              <button type="submit" disabled={!query.trim()}>
                Search <span aria-hidden="true">→</span>
              </button>
            </div>
          </form>
          <div className="example-row" aria-label="Example searches">
            <span>Try:</span>
            {examples.map((example) => (
              <button key={example} type="button" onClick={() => runExample(example)}>
                {example}
              </button>
            ))}
          </div>
          {!hasSearched && (
            <button className="browse-link" type="button" onClick={showAll}>
              Or browse all demonstration records
            </button>
          )}
        </div>
      </section>

      {hasSearched && (
        <section id="results" className="results-section">
          <div className="shell">
            <div className="demo-note" role="note">
              <strong>Prototype data</strong>
              <span>Names, summaries, and vote totals below are demonstration records for interface testing.</span>
            </div>
            <div className="results-heading">
              <div>
                <p className="eyebrow">Search results</p>
                <h2>{submittedQuery || "All demonstration records"}</h2>
                <p>{results.length} relevant {results.length === 1 ? "measure" : "measures"} found</p>
              </div>
              <button className="clear-button" type="button" onClick={() => {
                setFilters(initialFilters);
                setSubmittedQuery("");
                setQuery("");
                setHasSearched(false);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}>Start over</button>
            </div>

            <div className="filters" aria-label="Filter results">
              <FilterSelect label="Chamber" value={filters.chamber} onChange={(value) => updateFilter("chamber", value as "all" | Chamber)} options={[
                ["all", "All chambers"], ["House", "House"], ["Senate", "Senate"],
              ]} />
              <FilterSelect label="Party" value={filters.party} onChange={(value) => updateFilter("party", value as "all" | Party)} options={[
                ["all", "All parties"], ["Democratic", "Democratic"], ["Republican", "Republican"], ["Independent", "Independent"],
              ]} />
              <FilterSelect label="State" value={filters.state} onChange={(value) => updateFilter("state", value)} options={[
                ["all", "All states"], ...states.map((state) => [state, state] as [string, string]),
              ]} />
              <FilterSelect label="Vote" value={filters.position} onChange={(value) => updateFilter("position", value as "all" | VotePosition)} options={[
                ["all", "Any vote"], ["Yes", "Yes"], ["No", "No"], ["Not voting", "Not voting"],
              ]} />
              <FilterSelect label="Status" value={filters.status} onChange={(value) => updateFilter("status", value as "all" | BillStatus)} options={[
                ["all", "Any status"], ["became_law", "Became law"], ["passed_house", "Passed House"], ["passed_senate", "Passed Senate"], ["failed_house", "Failed House"], ["failed_senate", "Failed Senate"],
              ]} />
              <FilterSelect label="Date" value={filters.dateRange} onChange={(value) => updateFilter("dateRange", value as "all" | "1y" | "3y" | "5y")} options={[
                ["all", "Any date"], ["1y", "Past year"], ["3y", "Past 3 years"], ["5y", "Past 5 years"],
              ]} />
            </div>

            <div className="result-list">
              {results.map((bill) => <BillCard bill={bill} key={bill.id} />)}
              {results.length === 0 && (
                <div className="empty-state">
                  <span aria-hidden="true">0</span>
                  <h3>No records match those filters.</h3>
                  <p>Try a broader topic, remove a filter, or browse all demonstration records.</p>
                  <button type="button" onClick={() => setFilters(initialFilters)}>Clear filters</button>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {!hasSearched && (
        <section className="how-it-works">
          <div className="shell steps-grid">
            <article><span>01</span><h2>Ask a question</h2><p>Use everyday language. No bill number or legislative vocabulary required.</p></article>
            <article><span>02</span><h2>Follow the measure</h2><p>See whether it passed the House, the Senate, or became law.</p></article>
            <article><span>03</span><h2>Read the vote</h2><p>Compare party totals and open the individual roll-call record.</p></article>
          </div>
        </section>
      )}
    </main>
  );
}

function FilterSelect({ label, value, onChange, options }: {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  options: [string, string][];
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value || "all"} onChange={(event) => onChange(event.target.value)}>
        {options.map(([optionValue, optionLabel]) => (
          <option value={optionValue} key={optionValue}>{optionLabel}</option>
        ))}
      </select>
    </label>
  );
}
