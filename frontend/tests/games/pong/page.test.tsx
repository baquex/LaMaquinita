import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { FakeGame } from "../../fakeGame";
import { jsonResponse, renderApp } from "../../helpers";

vi.mock("../../../src/games/pong", async () => {
  const { FakeGame } = await import("../../fakeGame");
  return { createPongGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  const dto = { slug: "pong", name: "Pong", description: "x", thumbnail_url: null, status: "available" };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    jsonResponse({ data: String(input).endsWith("/leaderboard") ? [] : dto }),
  );
});
afterEach(() => vi.restoreAllMocks());

it("loads on the shared game page, without Lives or Level counters, and labels its stats", async () => {
  renderApp("/games/pong");
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.queryByText("Lives")).not.toBeInTheDocument();
  expect(screen.queryByText("Level")).not.toBeInTheDocument();
  act(() => FakeGame.instances[0].finish(1500, { pointsWon: 11, pointsLost: 8, returns: 10, longestRally: 3, timeSeconds: 60 }));
  const dialog = await screen.findByRole("dialog");
  for (const label of ["Your points", "Computer's points", "Longest rally"]) expect(dialog).toHaveTextContent(label);
});
