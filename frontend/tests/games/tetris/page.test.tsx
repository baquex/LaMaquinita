import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { FakeGame } from "../../fakeGame";
import { jsonResponse, renderApp } from "../../helpers";

vi.mock("../../../src/games/tetris", async () => {
  const { FakeGame } = await import("../../fakeGame");
  return { createTetrisGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  const dto = { slug: "tetris", name: "Tetris", description: "x", thumbnail_url: null, status: "available" };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    jsonResponse({ data: String(input).endsWith("/leaderboard") ? [] : dto }),
  );
});
afterEach(() => vi.restoreAllMocks());

it("loads on the shared game page, without a Lives counter, and labels its stats", async () => {
  renderApp("/games/tetris");
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.queryByText("Lives")).not.toBeInTheDocument();
  expect(screen.getAllByText("Level").length).toBeGreaterThan(0);
  act(() => FakeGame.instances[0].finish(900, { level: 1, lines: 8, tetrises: 1, pieces: 30, timeSeconds: 60 }));
  const dialog = await screen.findByRole("dialog");
  for (const label of ["Lines cleared", "Four lines at once", "Pieces placed"]) expect(dialog).toHaveTextContent(label);
});
