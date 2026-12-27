import { useState, type FormEvent } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ScorePhase } from "../hooks/useScoreFlow";
import { errorMessage, nameErrorMessage } from "../i18n/errors";
import { LeaderboardList } from "./Leaderboard";

const NAME_KEY = "lamaquinita.playerName";
const NAME_MAX = 20;

interface Props {
  phase: ScorePhase;
  onSubmit: (name: string) => void;
  onRetry: () => void;
}

/** End-of-game leaderboard step: checking → (name entry | not qualified) → saved. */
export function ScoreSubmission({ phase, onSubmit, onRetry }: Props) {
  const { t, i18n } = useLingui();
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      return "";
    }
  });

  switch (phase.kind) {
    case "idle":
      return null;
    case "checking":
      return (
        <p className="status-line" role="status"><Trans>Checking your score…</Trans></p>
      );
    case "error":
      return (
        <div className="error-box" role="alert">
          <p>{i18n._(errorMessage(phase.error.code))}</p>
          {["network", "server_error", "rate_limited", "unknown"].includes(phase.error.code) && (
            <button type="button" className="btn" onClick={onRetry}><Trans>Try again</Trans></button>
          )}
        </div>
      );
    case "notQualified":
      return <p className="status-line"><Trans>Your score didn't make the top 5. Keep trying!</Trans></p>;
    case "submitted": {
      const rank = phase.rank;
      return (
        <div className="end-board">
          <p className="saved" role="status">
            <Trans>Score saved! You're number {rank} on the leaderboard.</Trans>
          </p>
          <h3 className="side-heading"><Trans>Top 5</Trans></h3>
          <LeaderboardList entries={phase.leaderboard} highlightRank={rank} />
        </div>
      );
    }
    case "naming": {
      const rank = phase.rank;
      const fieldErrors = (phase.error?.details?.player_name as string[] | undefined) ?? [];
      const submit = (e: FormEvent) => {
        e.preventDefault();
        try {
          localStorage.setItem(NAME_KEY, name.trim());
        } catch {
          /* ignore */
        }
        onSubmit(name);
      };
      return (
        <form className="name-form" onSubmit={submit} noValidate>
          <p className="saved">
            <Trans>New high score! You're number {rank}.</Trans>
          </p>
          <label htmlFor="player-name"><Trans>Enter your name</Trans></label>
          <input
            id="player-name"
            name="player_name"
            type="text"
            value={name}
            maxLength={NAME_MAX}
            autoComplete="off"
            autoFocus
            placeholder={t`Your name`}
            aria-invalid={fieldErrors.length > 0}
            aria-describedby={phase.error ? "name-error" : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {phase.error && (
            <p id="name-error" className="field-error" role="alert">
              {fieldErrors.length > 0
                ? fieldErrors.map((c) => i18n._(nameErrorMessage(c))).join(" ")
                : i18n._(errorMessage(phase.error.code))}
            </p>
          )}
          <button type="submit" className="btn btn-primary" disabled={phase.submitting}>
            <Trans>Submit score</Trans>
          </button>
        </form>
      );
    }
  }
}
