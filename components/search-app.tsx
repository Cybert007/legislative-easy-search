"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type { Bill, BillSearchFilters, BillStatus, Chamber, Party, VotePosition } from "@/lib/types";
import { filterBills } from "@/lib/data-access";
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

export function SearchApp() {
  const [query, setQuery] = useState("");
  const [submittedQuery, setSubmittedQuery] = useState("");
  const [filters, setFilters] = useState<BillSearchFilters>(initialFilters);
  const [hasSearched, setHasSearched] = useState(false);
  const [bills, setBills] = useState<Bill[]>([]);
  const [source, setSource] = useState<"live" | "mock" | null>(null);
  const [notice, setNotice] = useState("");
  const [interpretation, setInterpretation] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const activeRequest = useRef<AbortController | null>(null);

  useEffect(() => () => activeRequest.current?.abort(), []);

  const states = useMemo(
    () => Array.from(new Set(bills.flatMap((bill) => bill.memberVotes.map((vote) => vote.state)))).sort(),
    [bills],
  );

  const results = useMemo(
    () => filterBills(bills, filters),
    [bills, filters],
  );

  async function executeSearch(value: string) {
    const clean = value.trim();
    if (!clean) return;
    activeRequest.current?.abort();
    const controller = new AbortController();
    activeRequest.current = controller;
    setSubmittedQuery(clean);
    setHasSearched(true);
    setFilters(initialFilters);
    setBills([]);
    setError("");
    setNotice("");
    setInterpretation([]);
    setIsLoading(true);
    window.setTimeout(() => document.getElementById("results")?.scrollIntoView({ behavior: "smooth" }), 50);

    try {
      const response = await fetch(`/api/search?q=${encodeURIComponent(clean)}`, { signal: controller.signal });
      const data = await response.json() as { bills?: Bill[]; source?: "live" | "mock"; notice?: string; interpretation?: string[]; error?: string };
      if (!response.ok) throw new Error(data.error || "Search failed.");
      setBills(data.bills ?? []);
      setSource(data.source ?? "live");
      setNotice(data.notice ?? "");
      setInterpretation(data.interpretation ?? []);
    } catch (searchError) {
      if (searchError instanceof DOMException && searchError.name === "AbortError") return;
      setError(searchError instanceof Error ? searchError.message : "The search could not be completed.");
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setIsLoading(false);
      }
    }
  }

  function cancelSearch() {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setIsLoading(false);
    setHasSearched(false);
    setSubmittedQuery("");
    setBills([]);
    setError("");
    setInterpretation([]);
  }

  function submitSearch(event?: FormEvent) {
    event?.preventDefault();
    void executeSearch(query);
  }

  function runExample(example: string) {
    setQuery(example);
    void executeSearch(example);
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
          <h1>Find the bills.<br />See the Votes.</h1>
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
              {isLoading && <button className="search-cancel-button" type="button" onClick={cancelSearch}>Cancel</button>}
              <button className="search-submit-button" type="submit" disabled={!query.trim()}>
                {isLoading ? "Search again" : "Search"} <span aria-hidden="true">→</span>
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
        </div>
      </section>

      {hasSearched && (
        <section id="results" className="results-section">
          <div className="shell">
            <div className="demo-note" role="note">
              <strong>{source === "mock" ? "Local preview data" : "Official public records"}</strong>
              <span>{notice || "Bill information comes from GovInfo and Congress.gov; recorded votes come from the House Clerk and U.S. Senate."}</span>
            </div>
            <div className="results-heading">
              <div>
                <p className="eyebrow">Search results</p>
                <h2>{submittedQuery || "Federal legislative records"}</h2>
                <p>{isLoading ? "Searching official federal records…" : `${results.length} relevant ${results.length === 1 ? "measure" : "measures"} found`}</p>
              </div>
              <button className="clear-button" type="button" onClick={() => {
                activeRequest.current?.abort();
                activeRequest.current = null;
                setIsLoading(false);
                setFilters(initialFilters);
                setSubmittedQuery("");
                setQuery("");
                setHasSearched(false);
                setBills([]);
                setError("");
                setSource(null);
                setInterpretation([]);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}>Start over</button>
            </div>

            {!isLoading && !error && bills.length > 0 && <div className="filters" aria-label="Filter results">
              <FilterSelect label="Chamber" value={filters.chamber} onChange={(value) => updateFilter("chamber", value as "all" | Chamber)} options={[
                ["all", "All chambers"], ["House", "House"], ["Senate", "Senate"],
              ]} />
              <FilterSelect label="Party" value={filters.party} onChange={(value) => updateFilter("party", value as "all" | Party)} options={[
                ["all", "All parties"], ["Democratic", "Democratic"], ["Republican", "Republican"], ["Independent", "Independent"], ["Other", "Other"],
              ]} />
              <FilterSelect label="State" value={filters.state} onChange={(value) => updateFilter("state", value)} options={[
                ["all", "All states"], ...states.map((state) => [state, state] as [string, string]),
              ]} />
              <FilterSelect label="Vote" value={filters.position} onChange={(value) => updateFilter("position", value as "all" | VotePosition)} options={[
                ["all", "Any vote"], ["Yes", "Yes"], ["No", "No"], ["Not voting", "Not voting"],
              ]} />
              <FilterSelect label="Status" value={filters.status} onChange={(value) => updateFilter("status", value as "all" | BillStatus)} options={[
                ["all", "Any status"], ["introduced", "Introduced"], ["became_law", "Became law"], ["passed_house", "Passed House"], ["passed_senate", "Passed Senate"], ["failed_house", "Failed House"], ["failed_senate", "Failed Senate"],
              ]} />
              <FilterSelect label="Date" value={filters.dateRange} onChange={(value) => updateFilter("dateRange", value as "all" | "1y" | "3y" | "5y")} options={[
                ["all", "Any date"], ["1y", "Past year"], ["3y", "Past 3 years"], ["5y", "Past 5 years"],
              ]} />
            </div>}

            {!isLoading && !error && interpretation.length > 0 && (
              <div className="search-interpretation" aria-label="How your question was interpreted">
                <strong>Understood as</strong>
                <div>{interpretation.map((item) => <span key={item}>{item}</span>)}</div>
              </div>
            )}

            <div className="result-list">
              {isLoading && (
                <div className="loading-state" role="status">
                  <span aria-hidden="true" />
                  <h3>Searching official records</h3>
                  <p>Finding relevant bills and matching their recorded House and Senate votes.</p>
                </div>
              )}
              {error && (
                <div className="empty-state error-state" role="alert">
                  <span aria-hidden="true">!</span>
                  <h3>We couldn’t complete that search.</h3>
                  <p>{error}</p>
                  <button type="button" onClick={() => void executeSearch(submittedQuery)}>Try again</button>
                </div>
              )}
              {results.map((bill) => <BillCard bill={bill} key={bill.id} />)}
              {!isLoading && !error && results.length === 0 && (
                <div className="empty-state">
                  <span aria-hidden="true">0</span>
                  <h3>No records match those filters.</h3>
                  <p>Try a broader topic, a different date period, or remove a filter.</p>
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
