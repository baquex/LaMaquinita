import { useId } from "react";
import { Trans } from "@lingui/react/macro";
import { AsyncView } from "./AsyncView";
import type { AsyncState } from "../hooks/useAsync";
import { useFormat } from "../hooks/useFormat";
import type { LeaderboardEntry } from "../types/api";

interface Props {
  state: AsyncState<LeaderboardEntry[]>;
  onRetry: () => void;
}

export function Leaderboard({ state, onRetry }: Props) {
  const titleId = useId();
  return (
    <section className="leaderboard" aria-labelledby={titleId}>
      <h2 id={titleId} className="side-heading">
        <Trans>Top 5</Trans>
      </h2>
      <AsyncView state={state} onRetry={onRetry}>
        {(entries) =>
          entries.length === 0 ? (
            <p className="status-line"><Trans>No scores yet. Be the first!</Trans></p>
          ) : (
            <LeaderboardList entries={entries} />
          )
        }
      </AsyncView>
    </section>
  );
}

/** The ranked rows on their own. `highlightRank` marks the player's new entry. */
export function LeaderboardList({ entries, highlightRank }: { entries: LeaderboardEntry[]; highlightRank?: number }) {
  const fmt = useFormat();
  return (
    <ol className="lb-list">
      {entries.map((e) => (
        <li key={e.rank} className={e.rank === highlightRank ? "lb-own" : undefined} aria-current={e.rank === highlightRank || undefined}>
          <span className="lb-rank">{e.rank}</span>
          <span className="lb-name">{e.player_name}</span>
          <span className="lb-score">{fmt.score(e.score)}</span>
          <time className="lb-date" dateTime={e.achieved_at}>{fmt.date(e.achieved_at)}</time>
        </li>
      ))}
    </ol>
  );
}
