"use client";

import Link from "next/link";
import { useRef } from "react";
import type { Bill } from "@/lib/types";
import { CopyImageButton } from "./copy-image-button";
import { VoteSummary } from "./vote-summary";

export function BillCard({ bill }: { bill: Bill }) {
  const cardRef = useRef<HTMLElement>(null);
  const date = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(bill.lastActionDate));

  return (
    <article className="bill-card" ref={cardRef}>
      <div className="bill-card-top">
        <div>
          <div className="bill-meta">
            <span className={`status-pill status-${bill.status}`}>{bill.statusLabel}</span>
            <span>{bill.number}</span>
            <span>{date}</span>
          </div>
          <h2><Link href={`/bills/${bill.id}`}>{bill.title}</Link></h2>
          <p>{bill.summary}</p>
        </div>
        <div className="bill-card-actions" data-capture-exclude="true">
          <CopyImageButton targetRef={cardRef} fileName={`${bill.number}-${bill.shortTitle}`} />
          <Link className="detail-link" href={`/bills/${bill.id}`}>
            View record <span aria-hidden="true">→</span>
          </Link>
        </div>
      </div>
      <div className="chamber-grid">
        <VoteSummary vote={bill.houseVote} />
        <VoteSummary vote={bill.senateVote} />
      </div>
      <div className="card-source-line">
        <span><strong>Full Transparency</strong> · wewanttransparency.com</span>
        <span>{bill.memberVotes.length > 0 ? `${bill.memberVotes.length} individual votes available` : "No final-passage roll call available"}</span>
      </div>
    </article>
  );
}
