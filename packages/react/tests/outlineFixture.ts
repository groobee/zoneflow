import { createUniverseLayoutModel, type UniverseModel } from "@zoneflow/core";
import type { RendererFrame } from "@zoneflow/renderer-dom";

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

export { zone, model, layoutModel, zoneVisual, pathVisual, pipeline };
