import { describe, expect, it } from "vitest";
import { chooseNearbyInteraction, PLAYER_RADIUS } from "../src/shared/geometry.ts";
import { MAPS } from "../src/shared/maps.ts";

describe("shared E interaction selection", () => {
  it("chooses a door over an overlapping hiding spot when the door is closer", () => {
    const map = MAPS.residence;
    const spot = map.hideSpots.find((s) => s.id === "hs_bed3_wardrobe")!;
    const door = map.doors.find((d) => d.id === "d_bed3_foyer")!;
    expect(Math.hypot(spot.ax - door.x, spot.ay - door.y)).toBeLessThan(100);

    const atDoor = chooseNearbyInteraction(door.x, door.y, map.hideSpots, map.doors, 100, 95);
    expect(atDoor?.kind).toBe("door");
    expect(atDoor?.kind === "door" ? atDoor.door.id : null).toBe(door.id);

    const atSpot = chooseNearbyInteraction(spot.ax, spot.ay, map.hideSpots, map.doors, 100, 95);
    expect(atSpot?.kind).toBe("spot");
    expect(atSpot?.kind === "spot" ? atSpot.spot.id : null).toBe(spot.id);
  });

  it("keeps a door usable when collision leaves a spot closer at its threshold", () => {
    const map = MAPS.residence;
    const pairs = [
      ["hs_laundry_cupboard", "d_laundry_backhall"],
      ["hs_bed_e_under", "d_bedroom_bath4"],
    ] as const;

    for (const [spotId, doorId] of pairs) {
      const spot = map.hideSpots.find((s) => s.id === spotId)!;
      const door = map.doors.find((d) => d.id === doorId)!;
      const distance = Math.hypot(spot.ax - door.x, spot.ay - door.y);
      const blocked = PLAYER_RADIUS + 8;
      const approach = {
        x: door.x + ((spot.ax - door.x) / distance) * blocked,
        y: door.y + ((spot.ay - door.y) / distance) * blocked,
      };
      expect(Math.hypot(approach.x - spot.ax, approach.y - spot.ay)).toBeLessThan(blocked);

      const atThreshold = chooseNearbyInteraction(approach.x, approach.y, map.hideSpots, map.doors, 105, 95);
      expect(atThreshold?.kind).toBe("door");
      expect(atThreshold?.kind === "door" ? atThreshold.door.id : null).toBe(door.id);

      const atSpot = chooseNearbyInteraction(spot.ax, spot.ay, map.hideSpots, map.doors, 105, 95);
      expect(atSpot?.kind).toBe("spot");
      expect(atSpot?.kind === "spot" ? atSpot.spot.id : null).toBe(spot.id);
    }
  });

  it("returns nothing when neither target is in range", () => {
    const map = MAPS.residence;
    expect(chooseNearbyInteraction(-1000, -1000, map.hideSpots, map.doors, 100, 95)).toBeNull();
  });
});
