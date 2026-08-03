"use client";

import { FormEvent, useState } from "react";
import type { RepresentativeContact, RepresentativeLookup } from "@/lib/representatives";
import { RepresentativeVotingHistory } from "@/components/representative-voting-history";

function ExternalLink({ href, children, className }: { href: string; children: React.ReactNode; className?: string }) {
  return <a className={className} href={href} target="_blank" rel="noreferrer">{children}</a>;
}

function RepresentativeCard({ person, onViewVotes, selected }: { person: RepresentativeContact; onViewVotes: () => void; selected: boolean }) {
  const phoneHref = person.phone ? `tel:${person.phone.replace(/\D/g, "")}` : "";
  return (
    <article className="representative-card">
      <span className="rep-role">{person.role}</span>
      <h2>{person.name}</h2>
      <p className="rep-identity">{person.party} · {person.districtLabel}</p>

      <dl className="rep-contact-list">
        {person.phone && <div><dt>Phone</dt><dd><a href={phoneHref}>{person.phone}</a></dd></div>}
        {person.officeAddress && <div><dt>Washington office</dt><dd>{person.officeAddress}</dd></div>}
      </dl>

      <div className="rep-actions">
        <button className="rep-voting-link" type="button" onClick={onViewVotes} aria-expanded={selected}>
          {selected ? "Viewing voting record" : "View recent votes →"}
        </button>
        {person.contactUrl && <ExternalLink className="rep-primary-link" href={person.contactUrl}>Contact online ↗</ExternalLink>}
        {person.officialWebsite && <ExternalLink href={person.officialWebsite}>Official website ↗</ExternalLink>}
        {person.profileUrl && <ExternalLink href={person.profileUrl}>{person.role === "U.S. Senator" ? "Official biography ↗" : "Official House profile ↗"}</ExternalLink>}
      </div>
    </article>
  );
}

export function RepresentativesTool() {
  const [address, setAddress] = useState("");
  const [result, setResult] = useState<RepresentativeLookup | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedRepresentative, setSelectedRepresentative] = useState<RepresentativeContact | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (address.trim().length < 10 || loading) return;
    setLoading(true);
    setError("");
    setResult(null);
    setSelectedRepresentative(null);

    try {
      const response = await fetch("/api/representatives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address: address.trim() }),
      });
      const data = await response.json() as RepresentativeLookup & { error?: string };
      if (!response.ok) throw new Error(data.error || "The lookup could not be completed.");
      setResult(data);
    } catch (lookupError) {
      setError(lookupError instanceof Error ? lookupError.message : "The lookup could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="representatives-page">
      <section className="representatives-hero">
        <div className="shell representatives-inner">
          <p className="eyebrow">Helpful resource</p>
          <h1>Find your representatives</h1>
          <p>Enter your full address to find the federal lawmakers who represent you and their official contact options.</p>
          <form onSubmit={submit} className="address-form">
            <label htmlFor="address">Full street address</label>
            <div>
              <input
                id="address"
                autoComplete="street-address"
                placeholder="200 E Colfax Ave, Denver, CO 80203"
                value={address}
                onChange={(event) => { setAddress(event.target.value); setError(""); }}
                aria-describedby="address-privacy"
                required
              />
              <button disabled={address.trim().length < 10 || loading} type="submit">
                {loading ? "Finding…" : "Find representatives →"}
              </button>
            </div>
            <small id="address-privacy">Your address is used only to identify your congressional district. Full Transparency does not store it.</small>
          </form>
          <div className="lookup-attribution">District lookup provided by the <ExternalLink href="https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html">U.S. Census Bureau ↗</ExternalLink></div>
          {error && <p className="representatives-error" role="alert">{error}</p>}
        </div>
      </section>

      {result && (
        <section className="shell representatives-results" aria-live="polite">
          <div className="representatives-status">
            <div><p className="eyebrow">Your federal delegation</p><h2>{result.stateName} · Congressional District {Number(result.district)}</h2></div>
            <p><strong>Address matched</strong><span>{result.matchedAddress}</span></p>
          </div>
          <div className="representative-grid">
            {result.representatives.map((person) => (
              <RepresentativeCard
                key={`${person.role}-${person.id}`}
                person={person}
                selected={selectedRepresentative?.id === person.id}
                onViewVotes={() => setSelectedRepresentative(person)}
              />
            ))}
          </div>
          {selectedRepresentative && (
            <RepresentativeVotingHistory
              key={selectedRepresentative.id}
              representative={selectedRepresentative}
              onClose={() => setSelectedRepresentative(null)}
            />
          )}
          <aside className="representatives-note">
            <div><span aria-hidden="true">i</span><p><strong>Official contact information</strong> Congressional offices generally use secure website forms rather than publishing direct email addresses. The links above lead to official government or member websites.</p></div>
            <div className="representative-sources">
              <ExternalLink href="https://www.house.gov/representatives/find-your-representative">House directory ↗</ExternalLink>
              <ExternalLink href="https://www.senate.gov/senators/How_to_correspond_senators.htm">Senate contact guide ↗</ExternalLink>
            </div>
          </aside>
        </section>
      )}
    </main>
  );
}
