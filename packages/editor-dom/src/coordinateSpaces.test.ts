import { describe, expect, it, vi } from "vitest";
import {
  createUniverseLayoutModel,
  createZoneLayout,
  updateZoneLayout,
  type Path,
  type UniverseLayoutModel,
  type UniverseModel,
  type Zone,
} from "@zoneflow/core";
import {
  defaultGraphLayoutEngine,
  type RenderPipelineInput,
  type RendererFrame,
} from "@zoneflow/renderer-dom";
import {
  createPathFromOutputAnchorDrag,
  resolveInputAnchorTargetZoneId,
  resolvePathDrop,
  resolvePathOutputAnchorScreenRect,
  resolveZoneAnchorScreenRect,
  retargetPathFromOutputAnchorDrag,
} from "./pathCreateEditor.js";
import { resolvePathAtScreenPoint } from "./pathHitTest.js";
import { resolveZoneDropPlacement } from "./zoneReparent.js";
import {
  moveEditorTargetByScreenDelta,
  getMoveEditorTargets,
  resolveMoveEditorDragOrigin,
  resolveMoveEditorObjectSnapGuides,
  snapZonesToCells,
  snapZonesToSlotPoints,
} from "./zoneMoveEditor.js";
import type { MoveEditorTarget } from "./moveEditorShared.js";

const CAMERA = { x: 0, y: 0, zoom: 1 };
const OBJECT_SNAP = { enabled: true };

function zone(id: string, over: Partial<Zone> = {}): Zone {
  return {
    id,
    parentZoneId: null,
    name: id,
    zoneType: "action",
    childZoneIds: [],
    pathIds: [],
    pathsById: {},
    ...over,
  };
}

function modelOf(zones: Zone[]): UniverseModel {
  return {
    version: "1",
    universeId: "u1",
    rootZoneIds: zones.filter((z) => z.parentZoneId === null).map((z) => z.id),
    zonesById: Object.fromEntries(zones.map((z) => [z.id, z])),
  };
}

function layoutOf(
  rects: Record<string, { x: number; y: number; width: number; height: number }>
): UniverseLayoutModel {
  let layoutModel = createUniverseLayoutModel({ universeId: "u1" });
  for (const [zoneId, rect] of Object.entries(rects)) {
    layoutModel = updateZoneLayout(layoutModel, zoneId, createZoneLayout(rect));
  }
  return layoutModel;
}

// A real graph layout (world rects) with everything visible.
function frameOf(
  model: UniverseModel,
  layoutModel: UniverseLayoutModel,
  resolvePathDisplay?: RenderPipelineInput["resolvePathDisplay"]
): RendererFrame {
  const graphLayout = defaultGraphLayoutEngine.compute({
    model,
    layoutModel,
    camera: CAMERA,
    resolvePathDisplay,
  } as RenderPipelineInput);
  return {
    pipeline: {
      graphLayout,
      density: { zoneDensityById: {}, pathDensityById: {} },
      visibility: {
        zoneVisibilityById: Object.fromEntries(
          Object.keys(graphLayout.zonesById).map((id) => [id, { isVisible: true }])
        ),
        pathVisibilityById: Object.fromEntries(
          Object.keys(graphLayout.pathsById).map((id) => [
            id,
            { shouldRenderNode: true, shouldRenderEdge: true },
          ])
        ),
      },
    },
  } as unknown as RendererFrame;
}

const zoneTarget = (zoneId: string) =>
  ({
    key: `zone:${zoneId}`,
    kind: "zone",
    zoneId,
    label: zoneId,
    rect: { x: 0, y: 0, width: 1, height: 1 },
  }) as MoveEditorTarget;

describe("object snap compares like with like", () => {
  // Container C at world (500, 300). Child K at local (47, 40) → world 547;
  // sibling S at local (50, 150) → its left edge is the world guide 550.
  const model = modelOf([
    zone("C", { zoneType: "container", childZoneIds: ["K", "S"] }),
    zone("K", { parentZoneId: "C" }),
    zone("S", { parentZoneId: "C" }),
  ]);

  it("snaps a nested zone to a sibling edge in world space", () => {
    const layoutModel = layoutOf({
      C: { x: 500, y: 300, width: 400, height: 300 },
      K: { x: 47, y: 40, width: 100, height: 60 },
      S: { x: 50, y: 150, width: 100, height: 60 },
    });
    const origin = resolveMoveEditorDragOrigin({
      model,
      layoutModel,
      target: zoneTarget("K"),
      frame: frameOf(model, layoutModel),
    })!;

    const next = moveEditorTargetByScreenDelta({
      layoutModel,
      camera: CAMERA,
      origin,
      deltaX: 0.5,
      deltaY: 0,
      objectSnap: OBJECT_SNAP,
    });
    const guides = resolveMoveEditorObjectSnapGuides({
      camera: CAMERA,
      origin,
      deltaX: 0.5,
      deltaY: 0,
      objectSnap: OBJECT_SNAP,
    });

    expect(next.zoneLayoutsById.K.x).toBe(50); // world 550 = S's left edge
    expect(guides.guideX).toBe(550); // reported in world space
  });

  it("does not jump to a guide that is only near in local coordinates", () => {
    // K at local 497 → world 997. Local 497 sits next to C's world left edge
    // (500), but in world space K's edges (997/1047/1097) have no guide near.
    const layoutModel = layoutOf({
      C: { x: 500, y: 300, width: 1300, height: 300 },
      K: { x: 497, y: 40, width: 100, height: 60 },
      S: { x: 50, y: 150, width: 100, height: 60 },
    });
    const origin = resolveMoveEditorDragOrigin({
      model,
      layoutModel,
      target: zoneTarget("K"),
      frame: frameOf(model, layoutModel),
    })!;

    const next = moveEditorTargetByScreenDelta({
      layoutModel,
      camera: CAMERA,
      origin,
      deltaX: 0,
      deltaY: 0,
      objectSnap: OBJECT_SNAP,
    });

    expect(next.zoneLayoutsById.K.x).toBe(497);
  });

  it("reports path-label guides where the label is actually drawn", () => {
    const path: Path = { id: "p1", key: "p1", name: "p1", target: null, rule: null };
    const pathModel = modelOf([
      zone("A", { pathIds: ["p1"], pathsById: { p1: path } }),
      zone("B"),
    ]);
    const layoutModel = layoutOf({
      A: { x: 0, y: 0, width: 200, height: 100 },
      B: { x: 400, y: 0, width: 200, height: 100 },
    });
    const target = {
      key: "path:p1",
      kind: "path",
      pathId: "p1",
      label: "p1",
      rect: { x: 0, y: 0, width: 1, height: 1 },
    } as MoveEditorTarget;
    const origin = resolveMoveEditorDragOrigin({
      model: pathModel,
      layoutModel,
      target,
      frame: frameOf(pathModel, layoutModel),
    })!;

    for (const deltaX of [5, 140, 195]) {
      const next = moveEditorTargetByScreenDelta({
        layoutModel,
        camera: CAMERA,
        origin,
        deltaX,
        deltaY: 0,
        objectSnap: OBJECT_SNAP,
      });
      const { guideX } = resolveMoveEditorObjectSnapGuides({
        camera: CAMERA,
        origin,
        deltaX,
        deltaY: 0,
        objectSnap: OBJECT_SNAP,
      });
      if (guideX === undefined) continue;

      const rect = frameOf(pathModel, next).pipeline.graphLayout.pathsById.p1.rect!;
      const edges = [rect.x, rect.x + rect.width / 2, rect.x + rect.width];
      expect(edges.some((edge) => Math.abs(edge - guideX) < 0.01)).toBe(true);
    }
  });
});

describe("cell snap uses the world grid for nested zones", () => {
  it("centers a child on a world cell center", () => {
    const model = modelOf([
      zone("C", { zoneType: "container", childZoneIds: ["K"] }),
      zone("K", { parentZoneId: "C" }),
    ]);
    const layoutModel = layoutOf({
      C: { x: 130, y: 70, width: 600, height: 400 },
      K: { x: 50, y: 50, width: 100, height: 60 },
    });
    const cells = { enabled: true, columns: [256, 80], rows: [256, 80] };

    const next = snapZonesToCells({ model, layoutModel, zoneIds: ["K"], cells });
    const k = next.zoneLayoutsById.K;

    // Cell centers (cell 256 + gutter 80): 128, 464, 800, …
    expect(130 + k.x + 50).toBe(128);
    expect(70 + k.y + 30).toBe(128);
  });
});

describe("exit to an ancestor ignores the ancestor's own inputDisabled", () => {
  const model = modelOf([
    zone("C", {
      zoneType: "container",
      childZoneIds: ["K"],
      inputDisabled: true,
    }),
    zone("K", {
      parentZoneId: "C",
      pathIds: ["p1"],
      pathsById: {
        p1: { id: "p1", key: "p1", name: "p1", target: null, rule: null },
      },
    }),
  ]);
  const layoutModel = layoutOf({
    C: { x: 0, y: 0, width: 600, height: 300 },
    K: { x: 40, y: 40, width: 160, height: 80 },
  });
  const frame = frameOf(model, layoutModel);

  it.each(["default", "circle"] as const)("hover, create and retarget agree with %s ports", (connectionPortShape) => {
    const outlet = resolveZoneAnchorScreenRect({
      frame,
      camera: CAMERA,
      zoneId: "C",
      kind: "outlet",
      connectionPortShape,
    })!;
    const point = {
      x: outlet.x + outlet.width / 2,
      y: outlet.y + outlet.height / 2,
    };

    const hovered = resolveInputAnchorTargetZoneId({
      model,
      frame,
      camera: CAMERA,
      point,
      sourceZoneId: "K",
      connectionPortShape,
      inputPortSnapPaddingY: 16,
    });
    expect(hovered).toBe("C");

    const belowExit = { x: point.x, y: outlet.y + outlet.height + 8 };
    expect(resolveInputAnchorTargetZoneId({
      model,
      frame,
      camera: CAMERA,
      sourceZoneId: "K",
      connectionPortShape,
      inputPortSnapPaddingY: 16,
      point: belowExit,
    })).toBeNull();

    const created = createPathFromOutputAnchorDrag({
      model,
      layoutModel,
      frame,
      sourceZoneId: "K",
      dropWorldPoint: point,
      targetZoneId: hovered,
    });
    expect(created).toBeDefined();

    const retargeted = retargetPathFromOutputAnchorDrag({
      model,
      sourceZoneId: "K",
      pathId: "p1",
      targetZoneId: "C",
    });
    expect(retargeted?.zonesById.K.pathsById.p1.target?.zoneId).toBe("C");
  });
});

describe("circle input ports", () => {
  const model = modelOf([
    zone("source"),
    zone("lower"),
    zone("upper"),
    zone("locked", { inputDisabled: true }),
  ]);
  const layoutModel = layoutOf({
    source: { x: 0, y: 0, width: 70, height: 40 },
    lower: { x: 200, y: 31, width: 100, height: 44 },
    upper: { x: 200, y: 10, width: 100, height: 44 },
    locked: { x: 200, y: 75, width: 100, height: 44 },
  });
  const frame = frameOf(model, layoutModel);

  it.each([0.25, 1, 3])("adds fixed screen padding above and below at zoom %s", (zoom) => {
    const camera = { x: 17, y: -31, zoom };
    const circle = resolveZoneAnchorScreenRect({
      frame, camera, zoneId: "upper", kind: "inlet", connectionPortShape: "circle",
    })!;
    const inlet = frame.pipeline.graphLayout.zonesById["upper"].anchors.inlet.point;
    const x = camera.x + inlet.x * zoom;
    const y = camera.y + inlet.y * zoom;
    const base = {
      model, frame, camera, sourceZoneId: "source", connectionPortShape: "circle",
      canConnect: (zoneId: string) => zoneId === "upper",
    } as const;

    expect(circle).toEqual({ x: x - 5 * zoom, y: y - 5 * zoom, width: 10 * zoom, height: 10 * zoom });
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x, y } })).toBe("upper");
    for (const direction of [-1, 1]) {
      const inside = { x, y: y + direction * (circle.height / 2 + 15) };
      const outside = { x, y: y + direction * (circle.height / 2 + 17) };
      expect(resolveInputAnchorTargetZoneId({ ...base, point: inside })).toBeNull();
      expect(resolveInputAnchorTargetZoneId({ ...base, point: inside, inputPortSnapPaddingY: 16 })).toBe("upper");
      expect(resolveInputAnchorTargetZoneId({ ...base, point: outside, inputPortSnapPaddingY: 16 })).toBeNull();
    }
  });

  it("chooses the nearest eligible port when snap ranges overlap", () => {
    const base = {
      model, frame, camera: CAMERA, sourceZoneId: "source",
      connectionPortShape: "circle", inputPortSnapPaddingY: 16,
    } as const;

    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 200, y: 41 } })).toBe("upper");
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 200, y: 44 } })).toBe("lower");
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 200, y: 32 } })).toBe("upper");
    expect(resolveInputAnchorTargetZoneId({
      ...base, point: { x: 200, y: 44 }, canConnect: (id) => id !== "lower",
    })).toBe("upper");
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 200, y: 97 } })).toBeNull();
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 222, y: 32 } })).toBeNull();
    expect(resolveInputAnchorTargetZoneId({ ...base, point: { x: 0, y: 20 } })).toBeNull();
  });

  it("reports a rejected port once on release only, including self and padded hits", () => {
    const resolvePathDropFallback = vi.fn(() => ({ cancel: true } as const));
    const base = {
      model, frame, camera: CAMERA, sourceZoneId: "source", pathId: "existing",
      connectionPortShape: "circle", inputPortSnapPaddingY: 16,
      canConnect: () => false, resolvePathDropFallback,
    } as const;
    const point = { x: 194, y: 19 };
    expect(resolveInputAnchorTargetZoneId({ ...base, point })).toBeNull();
    expect(resolvePathDropFallback).not.toHaveBeenCalled();
    expect(resolvePathDrop({ ...base, point })).toEqual({ cancel: true });
    expect(resolvePathDropFallback).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ rejectedZoneId: "upper", pathId: "existing", worldPoint: point })
    );
    expect(resolvePathDrop({ ...base, point: { x: 0, y: 20 } })).toEqual({ cancel: true });
    expect(resolvePathDropFallback).toHaveBeenLastCalledWith(
      expect.objectContaining({ rejectedZoneId: "source" })
    );
  });

  it("prefers an eligible overlapping port and preserves legacy drops without a fallback", () => {
    const base = {
      model, frame, camera: CAMERA, sourceZoneId: "source", point: { x: 200, y: 53 },
      connectionPortShape: "circle", inputPortSnapPaddingY: 16,
    } as const;
    const resolvePathDropFallback = vi.fn();
    expect(resolvePathDrop({
      ...base, resolvePathDropFallback, canConnect: (id) => id === "upper",
    })).toEqual({ targetZoneId: "upper" });
    expect(resolvePathDropFallback).not.toHaveBeenCalled();
    expect(resolvePathDrop({ ...base, canConnect: () => false })).toEqual({ targetZoneId: null });
    expect(resolvePathDrop({ ...base, point: { x: 0, y: 20 } })).toEqual({ targetZoneId: null });
  });

  it("distinguishes empty space from a fallback target and validates that target", () => {
    const base = {
      model, frame, camera: { x: 20, y: 10, zoom: 2 }, sourceZoneId: "source",
      point: { x: 560, y: 66 }, connectionPortShape: "circle",
    } as const;
    const empty = vi.fn(() => undefined);
    expect(resolvePathDrop({ ...base, resolvePathDropFallback: empty })).toEqual({ targetZoneId: null });
    expect(empty).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ worldPoint: { x: 270, y: 28 }, rejectedZoneId: null })
    );
    const resolvePathDropFallback = () => ({ targetZoneId: "upper" });
    expect(resolvePathDrop({ ...base, resolvePathDropFallback })).toEqual({ targetZoneId: "upper" });
    expect(resolvePathDrop({
      ...base, resolvePathDropFallback, canConnect: () => false,
    })).toEqual({ cancel: true });
    for (const targetZoneId of ["source", "locked", "missing"]) {
      expect(resolvePathDrop({
        ...base, resolvePathDropFallback: () => ({ targetZoneId }),
      })).toEqual({ cancel: true });
    }
  });

  it("keeps the smaller eligible inset first for unconfigured edge ports", () => {
    const model = modelOf([zone("big"), zone("small")]);
    const layoutModel = layoutOf({
      big: { x: 200, y: 0, width: 100, height: 100 },
      small: { x: 200, y: 25, width: 100, height: 40 },
    });
    expect(resolveInputAnchorTargetZoneId({
      model, frame: frameOf(model, layoutModel), camera: CAMERA, point: { x: 200, y: 50 },
    })).toBe("small");
  });
});

describe("allowReparent: false keeps the drop where it can land", () => {
  // Root zone R hovers over slot container D (lane "a" with a snap point).
  const model = modelOf([
    zone("D", {
      zoneType: "container",
      slots: [{ key: "a" }],
    }),
    zone("R"),
  ]);
  let layoutModel = layoutOf({
    D: { x: 0, y: 0, width: 600, height: 300 },
    R: { x: 30, y: 100, width: 80, height: 60 },
  });
  layoutModel = updateZoneLayout(layoutModel, "D", {
    slotLayoutsByKey: { a: { width: 200, snapPoints: [{ x: 100, y: 150 }] } },
  });

  it("reports the current parent and slot to canDropZone", () => {
    expect(
      resolveZoneDropPlacement({ model, layoutModel, zoneId: "R" })
        ?.targetParentZoneId
    ).toBe("D");
    expect(
      resolveZoneDropPlacement({
        model,
        layoutModel,
        zoneId: "R",
        allowReparent: false,
      })
    ).toMatchObject({ targetParentZoneId: null, slotKey: null });
  });

  it("does not snap into a lane of a parent it cannot join", () => {
    const snapped = snapZonesToSlotPoints({ model, layoutModel, zoneIds: ["R"] });
    const held = snapZonesToSlotPoints({
      model,
      layoutModel,
      zoneIds: ["R"],
      allowReparent: false,
    });

    expect(snapped.zoneLayoutsById.R.x).not.toBe(30);
    expect(held.zoneLayoutsById.R).toEqual(layoutModel.zoneLayoutsById.R);
  });
});

describe("attached path row geometry", () => {
  it.each([0.5, 1, 1.5])("shares the row outlet with edge hit-testing at zoom %s", (zoom) => {
    const branch = {
      id: "branch",
      key: "branch",
      name: "Branch",
      target: { universeId: "u1", zoneId: "B" },
      rule: null,
    };
    const model = modelOf([
      zone("A", { pathIds: [branch.id], pathsById: { [branch.id]: branch } }),
      zone("B"),
    ]);
    const layoutModel = layoutOf({
      A: { x: 100, y: 100, width: 200, height: 100 },
      B: { x: 500, y: 166, width: 200, height: 100 },
    });
    const frame = frameOf(model, layoutModel, () => "source-row");
    const camera = { x: 17, y: -23, zoom };
    const target = getMoveEditorTargets({ model, layoutModel, frame, camera })
      .find((item) => item.kind === "path" && item.pathId === branch.id);
    expect(target).toMatchObject({
      sourceRow: true,
      rect: { x: 17 + 100 * zoom, y: -23 + 200 * zoom, width: 200 * zoom, height: 32 * zoom },
    });
    const port = resolvePathOutputAnchorScreenRect({
      frame, camera, pathId: branch.id, connectionPortShape: "circle",
    })!;
    const center = { x: port.x + port.width / 2, y: port.y + port.height / 2 };
    expect(center).toEqual({ x: 17 + 300 * zoom, y: -23 + 216 * zoom });
    expect(resolvePathAtScreenPoint({ frame, camera, point: center })).toBe(branch.id);
    expect(resolvePathAtScreenPoint({
      frame, camera, point: { x: center.x, y: -23 + 150 * zoom }, thresholdPx: 1,
    })).toBeNull();
  });
});
