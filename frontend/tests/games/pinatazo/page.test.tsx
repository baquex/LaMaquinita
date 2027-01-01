import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { FakeGame } from "../../fakeGame";
import { jsonResponse, renderApp } from "../../helpers";

vi.mock("../../../src/games/pinatazo", async () => {
  const { FakeGame } = await import("../../fakeGame");
  return { createPinatazoGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  const dto = { slug: "pinatazo", name: "Pinatazo", description: "x", thumbnail_url: null, status: "available" };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    jsonResponse({ data: String(input).endsWith("/leaderboard") ? [] : dto }),
  );
});
afterEach(() => vi.restoreAllMocks());

it("loads on the shared game page, with lives and level, and labels its stats", async () => {
  renderApp("/games/pinatazo");
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.getAllByText("Lives").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Level").length).toBeGreaterThan(0);
  act(() => FakeGame.instances[0].finish(900, { level: 2, levelsCompleted: 1, broken: 9, candies: 12, bestStreak: 7, timeSeconds: 60 }));
  const dialog = await screen.findByRole("dialog");
  for (const label of ["Piñatas broken", "Candies caught", "Best candy streak"]) expect(dialog).toHaveTextContent(label);
});
