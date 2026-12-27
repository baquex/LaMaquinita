import { useLingui } from "@lingui/react";
import type { GameDto } from "../types/api";
import { findGameDefinition } from "../games/core/registry";

/** Translated game copy; falls back to the API's English text for games the frontend doesn't know yet. */
export function useGameText(game: GameDto) {
  const { i18n } = useLingui();
  const def = findGameDefinition(game.slug);
  return {
    title: def ? i18n._(def.messages.title) : game.name,
    description: def ? i18n._(def.messages.description) : (game.description ?? ""),
    instructions: def ? i18n._(def.messages.instructions) : "",
  };
}
