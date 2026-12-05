import { describe, expect, it } from "vitest";
import { thunderInterval } from "../src/server/weather.ts";

describe("storm scheduling", () => {
  it("shortens the gap as rain becomes heavy", () => {
    const light = thunderInterval(0.25, () => 0.5);
    const moderate = thunderInterval(0.6, () => 0.5);
    const heavy = thunderInterval(0.9, () => 0.5);
    expect(heavy).toBeLessThan(moderate);
    expect(moderate).toBeLessThan(light);
  });

  it("keeps every interval bounded and positive", () => {
    for (const rain of [-1, 0, 0.2, 0.5, 0.72, 1, 2]) {
      for (const roll of [0, 0.5, 1]) {
        const interval = thunderInterval(rain, () => roll);
        expect(interval).toBeGreaterThan(0);
        expect(interval).toBeLessThanOrEqual(70);
      }
    }
  });
});
