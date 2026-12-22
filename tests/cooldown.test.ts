import { describe, expect, it } from "vitest";
import { formatCountdown, VOTE_COOLDOWN_MS } from "../src/lib/cooldown";

describe("formatCountdown", () => {
  it("zeigt volle 24 Stunden direkt nach dem Vote", () => {
    expect(formatCountdown(VOTE_COOLDOWN_MS)).toBe("24:00:00");
    expect(formatCountdown(VOTE_COOLDOWN_MS - 1000)).toBe("23:59:59");
  });
  it("rundet angebrochene Sekunden auf, 00:00:00 erst am Ende", () => {
    expect(formatCountdown(1)).toBe("00:00:01");
    expect(formatCountdown(0)).toBe("00:00:00");
    expect(formatCountdown(-5000)).toBe("00:00:00");
  });
  it("formatiert Stunden, Minuten und Sekunden zweistellig", () => {
    expect(formatCountdown((3 * 3600 + 7 * 60 + 9) * 1000)).toBe("03:07:09");
  });
});
