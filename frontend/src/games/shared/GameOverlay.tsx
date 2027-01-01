import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Trans } from "@lingui/react/macro";
import { useLingui } from "@lingui/react";
import { useFormat } from "../../hooks/useFormat";
import type { GameDefinition } from "../core/registry";
import type { ArcadeGame, GameSnapshot } from "../core/types";
import type { GameLoadStatus, GameResult } from "../../hooks/useArcadeGame";

interface Props {
  status: GameLoadStatus;
  snapshot: GameSnapshot;
  result: GameResult | null;
  definition: GameDefinition;
  game: ArcadeGame | null;
  /** Platform content under the stats (leaderboard submission). */
  endSlot?: ReactNode;
  /** Drops the score and stats so `endSlot` (the saved top 5) has room. */
  hideSummary?: boolean;
  /** Starts a new game through the platform (so a server run is opened too). */
  onStart: () => void;
}

/** Translated state messages drawn over the canvas. The game itself never renders text. */
export function GameOverlay({ status, snapshot, result, definition, game, endSlot, hideSummary, onStart }: Props) {
  const { i18n } = useLingui();
  const fmt = useFormat();

  if (status === "loading") {
    return (
      <div className="overlay">
        <p className="overlay-text" role="status"><Trans>Loading…</Trans></p>
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="overlay" role="alert">
        <p className="overlay-text"><Trans>The game could not be loaded. Please reload the page.</Trans></p>
      </div>
    );
  }

  switch (snapshot.state) {
    case "idle":
      return (
        // Covers the whole canvas, so the click that starts the game never reaches the game as a move.
        <button type="button" className="overlay overlay-start" onClick={onStart}>
          <span className="overlay-text"><Trans>Click or tap here to start</Trans></span>
        </button>
      );
    case "ready":
      return (
        <div className="overlay overlay-bottom">
          <p className="overlay-text blink"><Trans>Press Space or tap to launch</Trans></p>
        </div>
      );
    case "paused":
      return (
        <div className="overlay">
          <div className="overlay-panel">
            <h2><Trans>Paused</Trans></h2>
            <button type="button" className="btn btn-primary" onClick={() => game?.resume()}>
              <Trans>Resume</Trans>
            </button>
          </div>
        </div>
      );
    case "lifeLost":
      return (
        <div className="overlay">
          <p className="overlay-text"><Trans>Life lost</Trans></p>
        </div>
      );
    case "levelComplete":
      return (
        <div className="overlay">
          <p className="overlay-text"><Trans>Level complete!</Trans></p>
        </div>
      );
    case "gameOver":
    case "victory": {
      if (!result) return null;
      const stats = Object.entries(result.stats).filter(([key]) => definition.statLabels[key]);
      return (
        <div className="overlay overlay-solid">
          <div className="overlay-panel" role="dialog" aria-labelledby="end-title">
            <h2 id="end-title">
              {result.outcome === "victory" ? <Trans>You win!</Trans> : <Trans>Game Over</Trans>}
            </h2>
            {!hideSummary && (
              <>
                <p className="final-score">
                  <span><Trans>Final score</Trans></span> <strong>{fmt.score(result.score)}</strong>
                </p>
                <dl className="end-stats">
                  {stats.map(([key, value]) => (
                    <div key={key}>
                      <dt>{i18n._(definition.statLabels[key])}</dt>
                      <dd>{fmt.number(value)}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {endSlot}
            <div className="end-actions">
              <button type="button" className="btn btn-primary" onClick={onStart}>
                <Trans>Play Again</Trans>
              </button>
              <Link className="btn" to="/"><Trans>Back to games</Trans></Link>
            </div>
          </div>
        </div>
      );
    }
    default:
      return null;
  }
}
