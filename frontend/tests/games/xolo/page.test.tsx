import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { FakeGame } from "../../fakeGame";
import { jsonResponse, renderApp } from "../../helpers";

vi.mock("../../../src/games/xolo", async () => {
  const { FakeGame } = await import("../../fakeGame");
  return { createXoloGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  const dto = { slug: "xolo", name: "Xolo", description: "x", thumbnail_url: null, status: "available" };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    jsonResponse({ data: String(input).endsWith("/leaderboard") ? [] : dto }),
  );
});
afterEach(() => vi.restoreAllMocks());

it("loads on the shared game page, with lives and level, and labels its stats", async () => {
  renderApp("/games/xolo");
  const start = await screen.findByRole("button", { name: "Start New Game" });
  await waitFor(() => expect(start).toBeEnabled());
  expect(screen.getAllByText("Lives").length).toBeGreaterThan(0);
  expect(screen.getAllByText("Level").length).toBeGreaterThan(0);
  act(() => FakeGame.instances[0].finish(3900, { level: 2, levelsCompleted: 1, crumbs: 250, chiles: 5, catsCaught: 3, treats: 1, timeSeconds: 90 }));
  const dialog = await screen.findByRole("dialog");
  for (const label of ["Crumbs eaten", "Chiles eaten", "Cats caught", "Fruit eaten"]) expect(dialog).toHaveTextContent(label);
});
