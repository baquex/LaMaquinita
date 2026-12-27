import { useLingui } from "@lingui/react";
import type { ActiveEffect } from "../hooks/useArcadeGame";
import type { GameDefinition } from "../games/core/registry";

/** Badges for the timed power-ups currently active, with a draining bar. Good = blue, bad = red. */
export function ActiveEffects({ effects, definition }: { effects: ActiveEffect[]; definition: GameDefinition }) {
  const { i18n } = useLingui();
  // The wrapper is always rendered so the page doesn't jump when a badge appears.
  return (
    <div className="effects" aria-live="polite">
      {effects.length > 0 && (
      <ul>
        {effects.map((e) => {
          const label = definition.effectLabels?.[e.id];
          return (
            <li key={e.key} className={`effect effect-${e.kind}`}>
              <span>{label ? i18n._(label) : e.id}</span>
              <span className="effect-bar" style={{ animationDuration: `${e.seconds}s` }} />
            </li>
          );
        })}
      </ul>
      )}
    </div>
  );
}
