import { describe, expect, it } from "vitest";
import { DISTRACTIONS, pickDistraction } from "../src/server/events.ts";
import { SOUND_LABELS } from "../src/shared/protocol.ts";

describe("distraction director", () => {
  it("has a readable caption for every sound event", () => {
    for (const def of DISTRACTIONS) {
      if (def.sound) expect(SOUND_LABELS[def.sound], def.id).toBeTruthy();
    }
  });

  it("never picks an event whose cooldown is active", () => {
    const cooldowns: Record<string, number> = {};
    for (const d of DISTRACTIONS) cooldowns[d.id] = 100;
    cooldowns["glass_break"] = 0;
    for (let i = 0; i < 80; i++) {
      const picked = pickDistraction({
        now: 10,
        cooldowns,
        killer: { x: 1200, y: 900, roomId: "foyer" },
        occupiedRooms: new Set(),
        rng: () => i / 80,
      });
      expect(picked?.def.id).toBe("glass_break");
    }
  });

  it("prefers rooms away from the killer", () => {
    let far = 0;
    let near = 0;
    for (let i = 0; i < 100; i++) {
      const picked = pickDistraction({
        now: 1000,
        cooldowns: {},
        killer: { x: 860, y: 400, roomId: "breakfast" },
        occupiedRooms: new Set(),
        rng: () => i / 100,
      });
      if (!picked) continue;
      const d = Math.hypot(picked.x - 860, picked.y - 400);
      if (d > 300) far++;
      else near++;
    }
    expect(far).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(near);
  });

  it("produces varied events over time", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const picked = pickDistraction({
        now: 1000 + i * 20,
        cooldowns: {},
        killer: { x: 1250, y: 1100, roomId: "foyer" },
        occupiedRooms: new Set(["master_suite", "den"]),
        rng: Math.random,
      });
      if (picked) seen.add(picked.def.id);
    }
    expect(seen.size).toBeGreaterThan(7);
  });
});
