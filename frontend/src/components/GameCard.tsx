import { Link } from "react-router-dom";
import { Trans } from "@lingui/react/macro";
import type { GameDto } from "../types/api";
import { useGameText } from "../hooks/useGameText";

export function GameCard({ game }: { game: GameDto }) {
  const { title, description } = useGameText(game);
  const available = game.status === "available";

  return (
    <article className={`game-card ${available ? "is-available" : "is-soon"}`}>
      <div className="game-card-thumb">
        {game.thumbnail_url && <img src={game.thumbnail_url} alt="" loading="lazy" width={320} height={200} />}
      </div>
      <div className="game-card-body">
        <h2>{title}</h2>
        <p>{description}</p>
        <div className="game-card-footer">
          {available ? (
            <>
              <span className="badge badge-ok">
                <Trans>Available</Trans>
              </span>
              <Link className="btn btn-primary" to={`/games/${game.slug}`}>
                <Trans>Play</Trans>
              </Link>
            </>
          ) : (
            <span className="badge badge-soon">
              <Trans>Coming Soon</Trans>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
