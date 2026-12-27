import type { PowerUpSettings } from "../config/powerups";
import type { PowerUpDef } from "./types";

export function buildPowerUpDefs(s: PowerUpSettings): PowerUpDef[] {
  return [
    {
      id: "paddleLarge", kind: "good", group: "paddleSize",
      durationSeconds: s.paddleLarge.durationSeconds, dropWeight: s.paddleLarge.dropWeight,
      apply: (t) => t.setPaddleScale(s.paddleLarge.scale ?? 1.5),
      expire: (t) => t.setPaddleScale(1),
    },
    {
      id: "laser", kind: "good",
      durationSeconds: s.laser.durationSeconds, dropWeight: s.laser.dropWeight,
      apply: (t) => t.setLaser(true),
      expire: (t) => t.setLaser(false),
    },
    {
      id: "multiball", kind: "good",
      durationSeconds: s.multiball.durationSeconds, dropWeight: s.multiball.dropWeight,
      apply: (t) => t.spawnExtraBalls(2),
      expire: () => {},
    },
    {
      id: "paddleSmall", kind: "bad", group: "paddleSize",
      durationSeconds: s.paddleSmall.durationSeconds, dropWeight: s.paddleSmall.dropWeight,
      apply: (t) => t.setPaddleScale(s.paddleSmall.scale ?? 0.65),
      expire: (t) => t.setPaddleScale(1),
    },
    {
      id: "ballFast", kind: "bad",
      durationSeconds: s.ballFast.durationSeconds, dropWeight: s.ballFast.dropWeight,
      apply: (t) => t.setSpeedScale(s.ballFast.scale ?? 1.35),
      expire: (t) => t.setSpeedScale(1),
    },
  ];
}
