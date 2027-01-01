import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { FakeGame } from "../../fakeGame";
import { jsonResponse, renderApp } from "../../helpers";

vi.mock("../../../src/games/ajolote", async () => {
  const { FakeGame } = await import("../../fakeGame");
  return { createAjoloteGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  const dto = { slug: "ajolote", name: "Ajolote", description: "x", thumbnail_url: null, status: "available" };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    jsonResponse({ data: String(input).endsWith("/leaderboard") ? [] : dto }),
  );
});
afterEach(() => vi.restoreAllMocks());

it("loads on the shared game page, with lives and level, and labels its stats", async () => {
  renderApp("/games/ajolote");
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.getAllByText("Lives").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Level").length).toBeGreaterThan(0);
  act(() => FakeGame.instances[0].finish(450, { level: 1, levelsCompleted: 0, flowers: 2, hops: 60, dives: 1, timeSeconds: 60 }));
  const dialog = await screen.findByRole("dialog");
  for (const label of ["Flowers delivered", "Dives"]) expect(dialog).toHaveTextContent(label);
});
