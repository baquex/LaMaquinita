import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { Trans, useLingui } from "@lingui/react/macro";
import { AsyncView } from "../components/AsyncView";
import { useArcadeGame } from "../hooks/useArcadeGame";
import { useAsync } from "../hooks/useAsync";
import { useFormat } from "../hooks/useFormat";
import { useGameText } from "../hooks/useGameText";
import { fetchGame } from "../services/api/games";
import { fetchLeaderboard } from "../services/api/scores";
import { useScoreFlow } from "../hooks/useScoreFlow";
import { getStoredMuted, storeMuted } from "../services/preferences";
import { ActiveEffects } from "../components/ActiveEffects";
import { Leaderboard } from "../components/Leaderboard";
import { ScoreSubmission } from "../components/ScoreSubmission";
import { findGameDefinition } from "../games/core/registry";
import { GameOverlay } from "../games/shared/GameOverlay";
import type { GameDto } from "../types/api";

export function GamePage() {
  const { slug = "" } = useParams();
  const { state, reload } = useAsync(() => fetchGame(slug), [slug]);
  return (
    <main className="page page-game">
      {state.status !== "success" && (
        <Link to="/" className="back-link"><Trans>← Back to games</Trans></Link>
      )}
      <AsyncView state={state} onRetry={reload}>
        {(game) => <GameView key={game.slug} game={game} />}
      </AsyncView>
    </main>
  );
}

function GameView({ game: dto }: { game: GameDto }) {
  const { t } = useLingui();
  const fmt = useFormat();
  const { title, instructions } = useGameText(dto);
  const definition = findGameDefinition(dto.slug);
  const playable = dto.status === "available" && !!definition?.load;
  // Decided once per visit from the screen shape; the canvas frame and the game's playfield use the same value.
  const [orientation] = useState<"portrait" | "landscape">(() =>
    typeof window !== "undefined" && window.innerWidth > window.innerHeight * 1.1 ? "landscape" : "portrait",
  );
  const showLives = definition?.hasLives !== false;
  const showLevel = definition?.hasLevels !== false;
  const aspect = definition?.aspectRatio?.[orientation] ?? 0.75;
  const { containerRef, game, status, snapshot, result, effects } = useArcadeGame(playable ? definition : undefined, orientation);

  const leaderboard = useAsync(() => fetchLeaderboard(dto.slug), [dto.slug]);
  const { setData: setBoard } = leaderboard;
  const flow = useScoreFlow(dto.slug, game, result, setBoard);

  const [muted, setMuted] = useState(getStoredMuted);
  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    storeMuted(next);
    game?.setMuted?.(next);
  };

  // Fullscreen applies to the stage (canvas + overlays + a compact HUD), not the whole page.
  const stageRef = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const canFullscreen = typeof document !== "undefined" && !!document.fullscreenEnabled;
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); // leaving the page
    };
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else void stageRef.current?.requestFullscreen?.().catch(() => undefined);
  };

  const state = snapshot.state;
  const canPause = state === "playing" || state === "paused";

  const togglePause = () => (state === "paused" ? game?.resume() : game?.pause());

  // P / Escape toggle pause from anywhere on the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === "p" || e.key === "P" || e.key === "Escape") togglePause();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!playable || !definition) {
    return (
      <section className="game-page">
        <Link to="/" className="back-link"><Trans>← Back to games</Trans></Link>
        <h1 className="page-title">{title}</h1>
        <p className="status-line"><Trans>Coming Soon</Trans></p>
      </section>
    );
  }

  return (
    <section className="game-page">
      <div className="game-heading">
        <Link to="/" className="back-link"><Trans>← Back to games</Trans></Link>
        <h1 className="page-title">{title}</h1>
      </div>
      <div className="game-layout">
        <div className="game-stage" ref={stageRef}>
          <dl className="stage-hud" aria-hidden="true">
            <div><dt><Trans>Score</Trans></dt><dd>{fmt.score(snapshot.score)}</dd></div>
            {showLives && <div><dt><Trans>Lives</Trans></dt><dd>{snapshot.lives ?? "–"}</dd></div>}
            {showLevel && <div><dt><Trans>Level</Trans></dt><dd>{snapshot.level ?? "–"}</dd></div>}
          </dl>
          <div className="game-canvas-frame" aria-label={t`Game area`} style={{ "--game-aspect": aspect } as CSSProperties}>
            <ActiveEffects effects={effects} definition={definition} />
            <div ref={containerRef} className="game-canvas" />
            <GameOverlay
              status={status}
              snapshot={snapshot}
              result={result}
              definition={definition}
              game={game}
              onPlayAgain={flow.startGame}
              hideSummary={flow.phase.kind === "submitted"}
              endSlot={<ScoreSubmission phase={flow.phase} onSubmit={flow.submit} onRetry={flow.retry} />}
            />
          </div>
        </div>
        <aside className="game-side">
          <dl className="hud" aria-live="off">
            <div>
              <dt><Trans>Score</Trans></dt>
              <dd>{fmt.score(snapshot.score)}</dd>
            </div>
            {showLives && (
              <div>
                <dt><Trans>Lives</Trans></dt>
                <dd>{snapshot.lives ?? "–"}</dd>
              </div>
            )}
            {showLevel && (
              <div>
                <dt><Trans>Level</Trans></dt>
                <dd>{snapshot.level ?? "–"}</dd>
              </div>
            )}
          </dl>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!game}
            onClick={(e) => {
              flow.startGame();
              e.currentTarget.blur(); // keep Space for launching the ball, not re-pressing this button
            }}
          >
            <Trans>Start New Game</Trans>
          </button>
          <button
            type="button"
            className="btn"
            disabled={!canPause}
            onClick={(e) => {
              togglePause();
              e.currentTarget.blur();
            }}
          >
            {state === "paused" ? <Trans>Resume</Trans> : <Trans>Pause</Trans>}
          </button>
          {game?.setMuted && (
            <button type="button" className="btn" aria-pressed={muted} onClick={(e) => { toggleMute(); e.currentTarget.blur(); }}>
              {muted ? <Trans>Sound: Off</Trans> : <Trans>Sound: On</Trans>}
            </button>
          )}
          {canFullscreen && (
            <button type="button" className="btn" aria-pressed={fullscreen} onClick={(e) => { toggleFullscreen(); e.currentTarget.blur(); }}>
              {fullscreen ? <Trans>Exit fullscreen</Trans> : <Trans>Fullscreen</Trans>}
            </button>
          )}
          <h2 className="side-heading"><Trans>How to play</Trans></h2>
          <p>{instructions}</p>
          <Leaderboard state={leaderboard.state} onRetry={leaderboard.reload} />
        </aside>
      </div>
    </section>
  );
}
