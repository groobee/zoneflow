import { describe, expect, it } from "vitest";
import { extendSelectionBoundsForPathRows } from "./selectionToolbar.js";

describe("bottom toolbar and attached path rows", () => {
  it.each([0.39, 0.43, 1])("reserves the whole row stack and add button at %s zoom", (zoom) => {
    const rect = { x: 200, y: 100, width: 250, height: 100 };
    const zones = [{ rect, pathRowsHeight: 96 }];
    const camera = { x: 28, y: -12, zoom };
    const bounds = {
      x: camera.x + rect.x * zoom,
      y: camera.y + (rect.y + rect.height) * zoom,
      width: rect.width * zoom,
      height: 32 * zoom,
    };
    const extended = extendSelectionBoundsForPathRows({ bounds, zones, camera, buttonOutset: 30 });

    expect(extended.y + extended.height).toBeCloseTo(camera.y + 296 * zoom + 30);
    expect(extended.x).toBe(bounds.x);
    expect(extended.width).toBe(bounds.width);
  });

  it("keeps the original bounds for zones without rows", () => {
    const bounds = { x: 100, y: 100, width: 100, height: 60 };
    expect(extendSelectionBoundsForPathRows({
      bounds,
      zones: [{ rect: bounds }],
      camera: { x: 0, y: 0, zoom: 1 },
      buttonOutset: 30,
    })).toEqual(bounds);
  });
});
