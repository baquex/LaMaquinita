import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../src/app/App";
import { I18nProvider } from "../src/i18n/I18nProvider";
import { clearSession } from "../src/services/api/session";
import { FakeGame } from "./fakeGame";
import { GAMES, jsonResponse } from "./helpers";

vi.mock("../src/games/breakout", async () => {
  const { FakeGame } = await import("./fakeGame");
  return { createBreakoutGame: () => new FakeGame() };
});

type Handler = (body: Record<string, unknown>) => Response;
const calls: { method: string; path: string; body: Record<string, unknown>; auth: string | null }[] = [];
let routes: Record<string, Handler> = {};

const err = (code: string, status: number, details: Record<string, unknown> = {}) =>
  jsonResponse({ error: { code, message_key: `errors.${code}`, details } }, status);
const entry = (rank: number, name: string, score: number) => ({ rank, player_name: name, score, achieved_at: "2026-12-11T18:00:00Z" });

beforeEach(() => {
  FakeGame.instances = [];
  calls.length = 0;
  localStorage.clear();
  clearSession();
  localStorage.setItem("lamaquinita.locale", "en");
  routes = {
    "GET /games/breakout": () => jsonResponse({ data: GAMES[0] }),
    "GET /games/breakout/leaderboard": () => jsonResponse({ data: [entry(1, "ZED", 900)] }),
    "POST /sessions": () => jsonResponse({ data: { session_id: "s", token: "tok" } }, 201),
    "POST /games/breakout/runs": () => jsonResponse({ data: { run_id: "run-1" } }, 201),
    "POST /games/breakout/runs/run-1/finish": () => jsonResponse({ data: { qualifies: true, rank: 2 } }),
    "POST /games/breakout/scores": () =>
      jsonResponse({ data: { score: entry(2, "Ana", 500), leaderboard: [entry(1, "ZED", 900), entry(2, "Ana", 500)] } }, 201),
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const path = String(input).replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ method, path, body, auth: (init?.headers as Record<string, string>)?.Authorization ?? null });
    const h = routes[`${method} ${path}`];
    return h ? h(body) : err("not_found", 404);
  });
});
afterEach(() => vi.restoreAllMocks());

async function openAndPlay() {
  render(
    <I18nProvider>
      <MemoryRouter initialEntries={["/games/breakout"]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nProvider>,
  );
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  await userEvent.click(start);
  await waitFor(() => expect(calls.some((c) => c.path === "/games/breakout/runs")).toBe(true));
  return FakeGame.instances[0];
}
const finishGame = (g: FakeGame, score: number) => act(() => g.finish(score));

describe("leaderboard display", () => {
  it("shows the top 5 with locale-formatted score and date", async () => {
    routes["GET /games/breakout/leaderboard"] = () =>
      jsonResponse({ data: [entry(1, "ZED", 12345), entry(2, "Ana", 900)] });
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={["/games/breakout"]}>
          <AppRoutes />
        </MemoryRouter>
      </I18nProvider>,
    );
    await screen.findByText("ZED");
    const board = screen.getByRole("region", { name: "Top 5" });
    expect(within(board).getByText("12,345")).toBeInTheDocument();
    expect(within(board).getAllByText("Dec 11, 2026")).toHaveLength(2);
  });

  it("shows an empty state and a retryable error", async () => {
    routes["GET /games/breakout/leaderboard"] = () => jsonResponse({ data: [] });
    const first = render(
      <I18nProvider>
        <MemoryRouter initialEntries={["/games/breakout"]}>
          <AppRoutes />
        </MemoryRouter>
      </I18nProvider>,
    );
    expect(await screen.findByText("No scores yet. Be the first!")).toBeInTheDocument();
    first.unmount();

    let fail = true;
    routes["GET /games/breakout/leaderboard"] = () => (fail ? err("server_error", 500) : jsonResponse({ data: [entry(1, "OK", 1)] }));
    render(
      <I18nProvider>
        <MemoryRouter initialEntries={["/games/breakout"]}>
          <AppRoutes />
        </MemoryRouter>
      </I18nProvider>,
    );
    expect(await screen.findByText(/went wrong on our side/)).toBeInTheDocument();
    fail = false;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("OK")).toBeInTheDocument();
  });
});

describe("score submission flow", () => {
  it("opens a run on start, validates at the end, asks for a name, submits and updates the board", async () => {
    const g = await openAndPlay();
    expect(calls.find((c) => c.path === "/games/breakout/runs")!.auth).toBe("Bearer tok");

    await finishGame(g, 500);
    const finish = calls.find((c) => c.path.endsWith("/finish"))!;
    expect(finish.body).toMatchObject({ score: 500, stats: { bricksDestroyed: 20 } });

    const input = await screen.findByLabelText("Enter your name");
    expect(screen.getByText(/New high score! You're number 2/)).toBeInTheDocument();
    await userEvent.type(input, "Ana María");
    expect(input).toHaveValue("Ana María"); // spaces and letters like "p" are typed, not treated as game keys
    expect(g.pause).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Submit score" }));

    expect(await screen.findByText(/Score saved! You're number 2/)).toBeInTheDocument();
    expect(calls.find((c) => c.path === "/games/breakout/scores")!.body).toEqual({ run_id: "run-1", player_name: "Ana María", score: 500 });
    const board = screen.getByRole("region", { name: "Top 5" });
    expect(await within(board).findByText("Ana")).toBeInTheDocument();
    // The end screen shows the new top 5 with the player's row marked, plus both ways out.
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getAllByRole("listitem")).toHaveLength(2);
    expect(dialog.getByText("Ana").closest("li")).toHaveAttribute("aria-current", "true");
    expect(dialog.queryByText("Final score")).not.toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Play Again" })).toBeInTheDocument();
    expect(dialog.getByRole("link", { name: "Back to games" })).toHaveAttribute("href", "/");
    expect(localStorage.getItem("lamaquinita.playerName")).toBe("Ana María");
  });

  it("does not ask for a name when the score doesn't qualify", async () => {
    routes["POST /games/breakout/runs/run-1/finish"] = () => jsonResponse({ data: { qualifies: false, rank: null } });
    const g = await openAndPlay();
    await finishGame(g, 3);
    expect(await screen.findByText(/didn't make the top 5/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Enter your name")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play Again" })).toBeInTheDocument();
  });

  it("shows translated field errors from the server and keeps the form usable", async () => {
    routes["POST /games/breakout/scores"] = () => err("validation_failed", 422, { player_name: ["blank"] });
    const g = await openAndPlay();
    await finishGame(g, 500);
    await screen.findByLabelText("Enter your name");
    await userEvent.click(screen.getByRole("button", { name: "Submit score" }));
    expect(await screen.findByText("Please enter a name.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit score" })).toBeEnabled();
  });

  it("explains a rejected score and offers no retry", async () => {
    routes["POST /games/breakout/runs/run-1/finish"] = () => err("invalid_score", 422, { reasons: ["score_inconsistent"] });
    const g = await openAndPlay();
    await finishGame(g, 999999);
    expect(await screen.findByText(/couldn't be verified/)).toBeInTheDocument();
    expect(within(screen.getByRole("dialog")).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("recovers from a network failure when retried", async () => {
    let fail = true;
    routes["POST /games/breakout/runs/run-1/finish"] = () =>
      fail ? err("server_error", 500) : jsonResponse({ data: { qualifies: true, rank: 1 } });
    const g = await openAndPlay();
    await finishGame(g, 500);
    const dialog = await screen.findByRole("dialog");
    expect(await within(dialog).findByText(/went wrong on our side/)).toBeInTheDocument();
    fail = false;
    await userEvent.click(within(dialog).getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Enter your name")).toBeInTheDocument();
  });

  it("explains when the run could not be recorded", async () => {
    routes["POST /games/breakout/runs"] = () => err("server_error", 500);
    const g = await openAndPlay();
    await finishGame(g, 500);
    expect(await screen.findByText(/wasn't recorded/)).toBeInTheDocument();
  });

  it("opens a fresh run for Play Again", async () => {
    const g = await openAndPlay();
    await finishGame(g, 500);
    await screen.findByLabelText("Enter your name");
    await userEvent.click(screen.getByRole("button", { name: "Play Again" }));
    await waitFor(() => expect(calls.filter((c) => c.path === "/games/breakout/runs")).toHaveLength(2));
    expect(g.start).toHaveBeenCalledTimes(2);
  });
});
