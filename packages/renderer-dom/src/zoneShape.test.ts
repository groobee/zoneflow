import { describe, expect, it } from "vitest";
import type { Zone } from "@zoneflow/core";
import { shouldDrawZoneOutlet } from "./zoneShape.js";

function zone(overrides: Partial<Zone> = {}): Zone {
  return {
    id: "z1",
    parentZoneId: null,
    zoneType: "action",
    name: "z1",
    pathIds: [],
    pathsById: {},
    childZoneIds: [],
    ...overrides,
  };
}

describe("shouldDrawZoneOutlet", () => {
  it("draws the outlet by default", () => {
    expect(shouldDrawZoneOutlet(zone())).toBe(true);
  });

  it("hides the outlet when the consumer predicate returns true", () => {
    const hideWithPaths = (z: Zone) => z.pathIds.length > 0;

    expect(shouldDrawZoneOutlet(zone({ pathIds: ["p1"] }), hideWithPaths)).toBe(false);
    expect(shouldDrawZoneOutlet(zone(), hideWithPaths)).toBe(true);
  });

  it("keeps outputDisabled zones hidden regardless of the predicate", () => {
    expect(shouldDrawZoneOutlet(zone({ outputDisabled: true }))).toBe(false);
    expect(shouldDrawZoneOutlet(zone({ outputDisabled: true }), () => false)).toBe(false);
  });
});
