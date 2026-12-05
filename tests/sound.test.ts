import { describe, expect, it } from "vitest";
import { computeAudibility, roomTransmission } from "../src/server/sound.ts";

const openAll: Record<string, boolean> = {};
for (const id of [
  "d_master_corridor", "d_closet_corridor", "d_westhall_corridor", "d_corridor_gallery",
  "d_gallery_foyer", "d_foyer_living", "d_living_dining", "d_dining_backhall", "d_backhall_garage",
  "d_gallery_kitchen", "d_foyer_kitchen", "d_kitchen_library", "d_mudroom_laundry",
]) openAll[id] = true;

describe("sound propagation", () => {
  it("is clearer in the same room than through walls", () => {
    const source = { x: 1450, y: 700, roomId: "kitchen" };
    const near = computeAudibility(source, { x: 1500, y: 700, facing: 0, roomId: "kitchen" }, {});
    const far = computeAudibility(source, { x: 2000, y: 700, facing: 0, roomId: "mudroom" }, {});
    expect(near.gain).toBeGreaterThan(far.gain);
    expect(near.muffle).toBeLessThan(far.muffle);
  });

  it("opening a door makes the next room louder", () => {
    const source = { x: 600, y: 400, roomId: "master_suite" };
    const listener = { x: 780, y: 400, facing: -Math.PI / 2, roomId: "corridor" };
    const closed = computeAudibility(source, listener, {});
    const opened = computeAudibility(source, listener, { d_master_corridor: true });
    expect(opened.gain).toBeGreaterThan(closed.gain);
    expect(opened.muffle).toBeLessThan(closed.muffle);
  });

  it("attenuates over distance and pans correctly", () => {
    const s = { x: 1400, y: 700, roomId: "kitchen" };
    const closer = computeAudibility(s, { x: 1500, y: 700, facing: 0, roomId: "kitchen" }, {});
    const further = computeAudibility(s, { x: 1900, y: 700, facing: 0, roomId: "kitchen" }, {});
    expect(closer.gain).toBeGreaterThan(further.gain);
    const right = computeAudibility({ x: 1400, y: 800, roomId: "kitchen" }, { x: 1400, y: 600, facing: 0, roomId: "kitchen" }, {});
    const left = computeAudibility({ x: 1400, y: 400, roomId: "kitchen" }, { x: 1400, y: 600, facing: 0, roomId: "kitchen" }, {});
    expect(right.pan).toBeGreaterThan(0);
    expect(left.pan).toBeLessThan(0);
  });

  it("fails closed through an unknown path", () => {
    const t = roomTransmission("garage", "master_suite", {});
    expect(t.exists).toBe(true);
    expect(t.factor).toBeLessThan(0.4);
  });
});
