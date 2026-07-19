import type { ChamberVote } from "@/lib/types";

export function VoteSummary({ vote }: { vote: ChamberVote | null }) {
  if (!vote) {
    return (
      <section className="vote-panel vote-panel-empty" aria-label="No recorded vote">
        <div className="vote-heading">
          <strong>Not voted</strong>
          <span>No recorded vote</span>
        </div>
        <p>This chamber has not recorded a vote on this measure.</p>
      </section>
    );
  }

  const total = Math.max(vote.yes + vote.no + (vote.present ?? 0) + vote.notVoting, 1);

  return (
    <section className="vote-panel" aria-label={`${vote.chamber} vote`}>
      <div className="vote-heading">
        <div>
          <span className="eyebrow">{vote.chamber}</span>
          <strong>{vote.result} {vote.yes}–{vote.no}</strong>
        </div>
        <span>{vote.question}</span>
      </div>
      <div className="total-bar" aria-label={`${vote.yes} yes, ${vote.no} no, ${vote.present ?? 0} present, ${vote.notVoting} not voting`}>
        <span className="yes" style={{ width: `${(vote.yes / total) * 100}%` }} />
        <span className="no" style={{ width: `${(vote.no / total) * 100}%` }} />
        <span className="absent" style={{ width: `${(((vote.present ?? 0) + vote.notVoting) / total) * 100}%` }} />
      </div>
      <div className="party-rows">
        {vote.parties.map((party) => {
          const partyTotal = Math.max(party.yes + party.no + (party.present ?? 0) + party.notVoting, 1);
          return (
            <div className="party-row" key={party.party}>
              <div>
                <span>{party.party}</span>
                <span><b>{party.yes}</b> yes · {party.no} no{(party.present ?? 0) > 0 ? ` · ${party.present} present` : ""}</span>
              </div>
              <div className="party-bar" aria-hidden="true">
                <span style={{ width: `${(party.yes / partyTotal) * 100}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
