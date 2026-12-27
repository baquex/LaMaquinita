import type { ReactElement } from "react";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AppRoutes } from "../src/app/App";
import { I18nProvider } from "../src/i18n/I18nProvider";

export function renderApp(path = "/"): ReturnType<typeof render> {
  return renderAt(<AppRoutes />, path);
}

export function renderAt(ui: ReactElement, path = "/") {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
    </I18nProvider>,
  );
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

export const GAMES = [
  { slug: "breakout", name: "Breakout", description: "x", thumbnail_url: "/thumbnails/breakout.svg", status: "available" },
  { slug: "tetris", name: "Tetris", description: "x", thumbnail_url: "/thumbnails/tetris.svg", status: "coming_soon" },
];
