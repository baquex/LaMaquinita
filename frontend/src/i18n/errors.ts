import { msg } from "@lingui/core/macro";
import type { MessageDescriptor } from "@lingui/core";

/** Server/client error codes → translatable messages. Unknown codes fall back to `unknown`. */
const ERROR_MESSAGES: Record<string, MessageDescriptor> = {
  network: msg`Can't reach the server. Check your connection and try again.`,
  rate_limited: msg`Too many requests. Please wait a moment and try again.`,
  not_found: msg`We couldn't find that.`,
  unauthorized: msg`Your session expired. Please try again.`,
  bad_request: msg`That request was not valid.`,
  server_error: msg`Something went wrong on our side. Please try again.`,
  unknown: msg`Something went wrong. Please try again.`,
  game_unavailable: msg`This game isn't available yet.`,
  invalid_score: msg`Your score couldn't be verified, so it can't be added to the leaderboard.`,
  run_already_finished: msg`This game was already recorded.`,
  already_submitted: msg`This score was already submitted.`,
  run_not_finished: msg`This score can't be submitted yet.`,
  score_mismatch: msg`This score can't be submitted.`,
  not_qualified: msg`Your score no longer makes the top 5.`,
  validation_failed: msg`Please check your name and try again.`,
  run_unavailable: msg`This game wasn't recorded, so its score can't go on the leaderboard.`,
};

/** Field-level codes for the player name (from the API's `details.player_name`). */
const NAME_MESSAGES: Record<string, MessageDescriptor> = {
  blank: msg`Please enter a name.`,
  too_long: msg`Names can have up to 20 characters.`,
  invalid_characters: msg`Names can't contain < or >.`,
};

export function nameErrorMessage(code: string): MessageDescriptor {
  return NAME_MESSAGES[code] ?? ERROR_MESSAGES.validation_failed;
}

export function errorMessage(code: string): MessageDescriptor {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.unknown;
}
