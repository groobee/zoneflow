import { describe, expect, it, vi } from "vitest";
import type { MoveEditorTarget } from "@zoneflow/editor-dom";
import type { ResolveTargetOutlineRadius } from "./editorRenderProps.js";
import { resolveScreenTargetOutlineRadius } from "./targetOutlineRadius.js";
import { zone, model, layoutModel, zoneVisual, pathVisual, pipeline } from "../../tests/outlineFixture.js";

const zoneTarget: MoveEditorTarget = {
  key: "zone:start",
  kind: "zone",
  zoneId: zone.id,
  label: zone.name,
  rect: { x: 8, y: 16, width: 80, height: 48 },
};
const pathTarget: MoveEditorTarget = {
  key: "path:route",
  kind: "path",
  pathId: "route",
  sourceRow: true,
  label: "Route",
  rect: { x: 8, y: 64, width: 80, height: 16 },
};

describe("target outline radius", () => {
  it("uses the rendered zone density and scales each corner once", () => {
    const resolveRadius = vi.fn<ResolveTargetOutlineRadius>(() => [12, 8, 0, 0]);
    const context = { model, layoutModel, zoom: 0.5 };

    expect(resolveScreenTargetOutlineRadius(resolveRadius, zoneTarget, pipeline, context))
      .toBe("6px 4px 0px 0px");
    expect(resolveRadius).toHaveBeenCalledWith({
      ...context,
      kind: "zone",
      zoneVisual,
      density: "farest",
    });
  });

  it("passes the source zone and path row geometry and keeps percentage corners", () => {
    const resolveRadius = vi.fn<ResolveTargetOutlineRadius>(() => [0, 0, 12, "50%"]);
    const context = { model, layoutModel, zoom: 1.5 };

    expect(resolveScreenTargetOutlineRadius(resolveRadius, pathTarget, pipeline, context))
      .toBe("0px 0px 18px 50%");
    expect(resolveRadius).toHaveBeenCalledWith({
      ...context,
      kind: "path",
      pathVisual,
      sourceZoneVisual: zoneVisual,
      mode: "full",
    });
  });

  it.each([
    [0, "0px"],
    ["50%", "50%"],
    [null, undefined],
    [undefined, undefined],
  ] as const)("resolves a uniform radius or fallback for %s", (radius, expected) => {
    expect(resolveScreenTargetOutlineRadius(() => radius, zoneTarget, pipeline, {
      model,
      layoutModel,
      zoom: 0.25,
    })).toBe(expected);
  });

  it("retains the original edge-chip outline without invoking the node resolver", () => {
    const resolveRadius = vi.fn<ResolveTargetOutlineRadius>(() => 8);
    const edgeChip = { ...pathTarget, sourceRow: false, nodeHidden: true };

    expect(resolveScreenTargetOutlineRadius(resolveRadius, edgeChip, pipeline, {
      model,
      layoutModel,
      zoom: 1,
    })).toBeUndefined();
    expect(resolveRadius).not.toHaveBeenCalled();
  });
});
