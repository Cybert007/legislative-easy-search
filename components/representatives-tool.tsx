"use client";

import { FormEvent, useState } from "react";

const mockRepresentatives = [
  { role: "U.S. Representative", name: "Jordan Brooks", district: "TX-21", party: "Republican", phone: "(202) 225-0000" },
  { role: "U.S. Senator", name: "Casey Hart", district: "Texas", party: "Democratic", phone: "(202) 224-0000" },
  { role: "U.S. Senator", name: "Drew Iverson", district: "Texas", party: "Republican", phone: "(202) 224-0000" },
];

export function RepresentativesTool() {
  const [zip, setZip] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (/^\d{5}$/.test(zip)) setSubmitted(true);
  }

  return (
    <main className="representatives-page">
      <section className="representatives-hero">
        <div className="shell representatives-inner">
          <p className="eyebrow">Helpful resource</p>
          <h1>Find your representatives</h1>
          <p>Enter your ZIP code to find the federal lawmakers who represent your area and their official contact options.</p>
          <form onSubmit={submit} className="zip-form">
            <label htmlFor="zip">ZIP code</label>
            <div><input id="zip" inputMode="numeric" maxLength={5} placeholder="78258" value={zip} onChange={(event) => { setZip(event.target.value.replace(/\D/g, "")); setSubmitted(false); }} /><button disabled={!/^\d{5}$/.test(zip)} type="submit">Find representatives →</button></div>
            <small>Demonstration only. A live version will use an official address-to-district service.</small>
          </form>
        </div>
      </section>
      {submitted && <section className="shell representatives-results">
        <div className="demo-note"><strong>Mock results for {zip}</strong><span>Contact details below are placeholders, not real office information.</span></div>
        <div className="representative-grid">
          {mockRepresentatives.map((person) => <article key={`${person.role}-${person.name}`}>
            <span className="rep-role">{person.role}</span><h2>{person.name}</h2><p>{person.party} · {person.district}</p>
            <div><a href="#mock-contact" onClick={(event) => event.preventDefault()}>Official website ↗</a><a href={`tel:${person.phone.replace(/\D/g, "")}`}>{person.phone}</a></div>
          </article>)}
        </div>
      </section>}
    </main>
  );
}
