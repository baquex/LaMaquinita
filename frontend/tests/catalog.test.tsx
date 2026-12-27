import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GAMES, jsonResponse, renderApp } from "./helpers";

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
});
afterEach(() => vi.restoreAllMocks());

describe("catalog", () => {
  it("shows Play for available games and Coming Soon for the rest", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ data: GAMES }));
    renderApp("/");
    expect(await screen.findByRole("heading", { name: "Breakout" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Play" })).toHaveAttribute("href", "/games/breakout");
    expect(screen.getAllByText("Coming Soon")).toHaveLength(1);
    expect(screen.getAllByRole("link", { name: "Play" })).toHaveLength(1);
  });

  it("switches language at runtime without reloading, and persists it", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ data: GAMES }));
    renderApp("/");
    await screen.findByText("Choose your game");
    await userEvent.selectOptions(screen.getByLabelText("Language"), "es-MX");
    expect(await screen.findByText("Elige tu juego")).toBeInTheDocument();
    expect(screen.getByText("Próximamente")).toBeInTheDocument();
    expect(localStorage.getItem("lamaquinita.locale")).toBe("es-MX");
    expect(document.documentElement.lang).toBe("es-MX");
  });

  it("shows a translated error with retry when the API fails", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("fail"));
    spy.mockResolvedValue(jsonResponse({ data: GAMES }));
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("Can't reach the server");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getByRole("heading", { name: "Breakout" })).toBeInTheDocument());
  });
});

describe("game page", () => {
  it("renders the game shell and does not auto-start", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ data: GAMES[0] }));
    renderApp("/games/breakout");
    expect(await screen.findByRole("heading", { name: "Breakout" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Start New Game" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to games/ })).toHaveAttribute("href", "/");
  });

  it("shows a not-found error for unknown games", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse({ error: { code: "not_found", message_key: "errors.not_found", details: {} } }, 404),
    );
    renderApp("/games/nope");
    expect(await screen.findByRole("alert")).toHaveTextContent("couldn't find that");
  });
});
