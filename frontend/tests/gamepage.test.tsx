import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../src/app/App";
import { I18nProvider } from "../src/i18n/I18nProvider";
import { FakeGame } from "./fakeGame";
import { GAMES, jsonResponse } from "./helpers";

vi.mock("../src/games/breakout", async () => {
  const { FakeGame } = await import("./fakeGame");
  return { createBreakoutGame: () => new FakeGame() };
});

beforeEach(() => {
  FakeGame.instances = [];
  localStorage.clear();
  localStorage.setItem("lamaquinita.locale", "en");
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) =>
    String(input).endsWith("/leaderboard") ? jsonResponse({ data: [] }) : jsonResponse({ data: GAMES[0] }),
  );
});
afterEach(() => vi.restoreAllMocks());

const page = (strict = false) => {
  const tree = (
    <I18nProvider>
      <MemoryRouter initialEntries={["/games/breakout"]}>
        <AppRoutes />
      </MemoryRouter>
    </I18nProvider>
  );
  return render(strict ? <StrictMode>{tree}</StrictMode> : tree);
};

describe("Breakout game page", () => {
  it("initializes the game but never starts it automatically", async () => {
    page();
    await screen.findByText("Click or tap here to start");
    const game = FakeGame.instances[0];
    expect(game.initialize).toHaveBeenCalled();
    expect(game.start).not.toHaveBeenCalled();
    expect(game.getSnapshot().state).toBe("idle");
  });

  it("clicking the game area starts it, once", async () => {
    page();
    await userEvent.click(await screen.findByRole("button", { name: "Click or tap here to start" }));
    expect(FakeGame.instances[0].start).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Click or tap here to start" })).not.toBeInTheDocument();
  });

  it("Start New Game starts, HUD updates, and pause/resume work", async () => {
    page();
    const start = await screen.findByRole("button", { name: "Start New Game" });
    await waitFor(() => expect(start).toBeEnabled());
    await userEvent.click(start);
    expect(FakeGame.instances[0].start).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Press Space or tap to launch")).toBeInTheDocument();

    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause).toBeDisabled(); // only while playing
    act(() => FakeGame.instances[0].setState("playing"));
    await userEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(FakeGame.instances[0].pause).toHaveBeenCalled();
    expect(await screen.findByText("Paused")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Resume" })[0]);
    expect(FakeGame.instances[0].resume).toHaveBeenCalled();
  });

  it("shows the end screen with score and play-again / back actions", async () => {
    page();
    await waitFor(async () => expect(await screen.findByRole("button", { name: "Start New Game" })).toBeEnabled());
    const g = FakeGame.instances[0];
    act(() => {
      g.setState("ready");
      g.setState("gameOver", { score: 1234 });
      g.events.emit("gameEnded", { outcome: "gameOver", score: 1234, stats: { bricksDestroyed: 12, timeSeconds: 40 } });
    });
    expect(await screen.findByRole("dialog")).toHaveTextContent("Game Over");
    expect(screen.getByRole("dialog")).toHaveTextContent("1,234");
    expect(screen.getByRole("dialog")).toHaveTextContent("Bricks destroyed");
    expect(screen.getByRole("link", { name: "Back to games" })).toHaveAttribute("href", "/");
    await userEvent.click(screen.getByRole("button", { name: "Play Again" }));
    expect(g.start).toHaveBeenCalled();
  });

  it("destroys the game when leaving the page", async () => {
    const { unmount } = page();
    await screen.findByText("Click or tap here to start");
    const g = FakeGame.instances[0];
    unmount();
    expect(g.destroy).toHaveBeenCalled();
  });

  it("leaves no live instance behind after StrictMode's double mount", async () => {
    const { unmount } = page(true);
    await screen.findByText("Click or tap here to start");
    await waitFor(() => expect(FakeGame.instances.length).toBeGreaterThan(0));
    const live = () => FakeGame.instances.filter((g) => g.destroy.mock.calls.length === 0);
    await waitFor(() => expect(live()).toHaveLength(1));
    unmount();
    expect(live()).toHaveLength(0);
  });

  it("persists the mute preference, passes it to the game and toggles at runtime", async () => {
    localStorage.setItem("lamaquinita.muted", "1");
    page();
    const btn = await screen.findByRole("button", { name: "Sound: Off" });
    expect(FakeGame.instances[0].initialize).toHaveBeenCalledWith(expect.objectContaining({ muted: true }));
    await userEvent.click(btn);
    expect(FakeGame.instances[0].setMuted).toHaveBeenCalledWith(false);
    expect(localStorage.getItem("lamaquinita.muted")).toBe("0");
    expect(screen.getByRole("button", { name: "Sound: On" })).toHaveAttribute("aria-pressed", "false");
  });

  it("shows active power-ups from notices (translated) and clears them when the ball is lost", async () => {
    page();
    await waitFor(async () => expect(await screen.findByRole("button", { name: "Start New Game" })).toBeEnabled());
    const g = FakeGame.instances[0];
    act(() => {
      g.setState("playing", { lives: 3, level: 1 });
      g.events.emit("notice", { code: "powerUpStarted", params: { id: "laser", kind: "good", seconds: 10 } });
      g.events.emit("notice", { code: "powerUpStarted", params: { id: "multiball", kind: "good", seconds: 0 } });
      g.events.emit("notice", { code: "powerUpStarted", params: { id: "ballFast", kind: "bad", seconds: 8 } });
    });
    const list = await screen.findByRole("list");
    expect(list).toHaveTextContent("Laser");
    expect(list).toHaveTextContent("Fast ball");
    expect(list).not.toHaveTextContent("Multiball");
    act(() => g.events.emit("notice", { code: "powerUpEnded", params: { id: "laser" } }));
    expect(screen.getByRole("list")).not.toHaveTextContent("Laser");
    act(() => g.setState("lifeLost"));
    await waitFor(() => expect(screen.queryByText("Fast ball")).not.toBeInTheDocument());
  });

  it("offers fullscreen when the browser supports it and requests it on the stage", async () => {
    Object.defineProperty(document, "fullscreenEnabled", { value: true, configurable: true });
    const request = vi.fn(async () => {});
    HTMLElement.prototype.requestFullscreen = request;
    try {
      page();
      await userEvent.click(await screen.findByRole("button", { name: "Fullscreen" }));
      expect(request).toHaveBeenCalled();
    } finally {
      Object.defineProperty(document, "fullscreenEnabled", { value: undefined, configurable: true });
      // @ts-expect-error cleanup of the test stub
      delete HTMLElement.prototype.requestFullscreen;
    }
  });

  it("hides the fullscreen button when unsupported", async () => {
    page();
    await screen.findByRole("button", { name: "Start New Game" });
    expect(screen.queryByRole("button", { name: "Fullscreen" })).not.toBeInTheDocument();
  });

  it("picks the playfield shape from the screen and sizes the frame to match", async () => {
    const w = Object.getOwnPropertyDescriptor(window, "innerWidth");
    const h = Object.getOwnPropertyDescriptor(window, "innerHeight");
    const set = (width: number, height: number) => {
      Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
      Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
    };
    try {
      set(1440, 800);
      const first = page();
      await screen.findByText("Click or tap here to start");
      expect(FakeGame.instances[0].initialize).toHaveBeenCalledWith(expect.objectContaining({ orientation: "landscape" }));
      expect(screen.getByLabelText("Game area").style.getPropertyValue("--game-aspect")).toBe(String(800 / 600));
      first.unmount();

      FakeGame.instances = [];
      set(390, 844);
      page();
      await screen.findByText("Click or tap here to start");
      expect(FakeGame.instances[0].initialize).toHaveBeenCalledWith(expect.objectContaining({ orientation: "portrait" }));
      expect(screen.getByLabelText("Game area").style.getPropertyValue("--game-aspect")).toBe(String(480 / 640));
    } finally {
      if (w) Object.defineProperty(window, "innerWidth", w);
      if (h) Object.defineProperty(window, "innerHeight", h);
    }
  });
});
