import { Trans } from "@lingui/react/macro";
import { AsyncView } from "../components/AsyncView";
import { GameCard } from "../components/GameCard";
import { useAsync } from "../hooks/useAsync";
import { fetchGames } from "../services/api/games";

export function HomePage() {
  const { state, reload } = useAsync(fetchGames, []);
  return (
    <main className="page">
      <h1 className="page-title">
        <Trans>Choose your game</Trans>
      </h1>
      <AsyncView state={state} onRetry={reload}>
        {(games) => (
          <div className="game-grid">
            {games.map((g) => (
              <GameCard key={g.slug} game={g} />
            ))}
          </div>
        )}
      </AsyncView>
    </main>
  );
}
