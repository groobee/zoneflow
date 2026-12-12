import { describe, expect, it, vi } from "vitest";
import { createUniverseLayoutModel, type UniverseModel } from "@zoneflow/core";
import type { MoveEditorTarget } from "@zoneflow/editor-dom";
import type { RendererFrame } from "@zoneflow/renderer-dom";
import type { ResolveTargetOutlineRadius } from "./editorRenderProps.js";
import { resolveScreenTargetOutlineRadius } from "./targetOutlineRadius.js";

const zone: UniverseModel["zonesById"][string] = {
  id: "start",
  name: "Start",
  zoneType: "action",
  parentZoneId: null,
  childZoneIds: [],
  pathIds: ["route"],
  pathsById: { route: { id: "route", key: "route", name: "Route", rule: null } },
};
const model: UniverseModel = {
  version: "1",
  universeId: "universe",
  rootZoneIds: [zone.id],
  zonesById: { [zone.id]: zone },
};
const layoutModel = createUniverseLayoutModel({ universeId: model.universeId });
const zoneVisual = {
  universeId: model.universeId,
  zoneId: zone.id,
  zone,
  rect: { x: 40, y: 80, width: 160, height: 96 },
  pathRowsHeight: 32,
  anchors: {
    inlet: { point: { x: 40, y: 128 } },
    outlet: { point: { x: 200, y: 128 } },
  },
};
const pathVisual = {
  universeId: model.universeId,
  pathId: "route",
  sourceZoneId: zone.id,
  path: zone.pathsById.route,
  display: "source-row",
  rect: { x: 40, y: 176, width: 160, height: 32 },
} as const;
const pipeline: Pick<RendererFrame["pipeline"], "graphLayout" | "density"> = {
  graphLayout: {
    zonesById: { [zone.id]: zoneVisual },
    pathsById: { route: pathVisual },
    edgesByPathId: {},
  },
  density: {
    zoneDensityById: { [zone.id]: "farest" },
    pathDensityById: { route: "full" },
  },
};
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

describe("unselected hover outline radius", () => {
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
