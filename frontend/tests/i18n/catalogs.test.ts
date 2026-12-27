import { describe, expect, it } from "vitest";
import { messages as en } from "../../src/i18n/locales/en/messages.po";
import { messages as es } from "../../src/i18n/locales/es-MX/messages.po";

describe("translation catalogs", () => {
  it("es-MX has a non-empty translation for every source message", () => {
    const missing = Object.keys(en).filter((id) => !es[id] || (Array.isArray(es[id]) ? es[id].length === 0 : false));
    expect(missing).toEqual([]);
    expect(Object.keys(es).sort()).toEqual(Object.keys(en).sort());
  });
});
