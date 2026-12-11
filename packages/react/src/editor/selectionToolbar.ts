import type { CameraState, Rect, ZoneVisualNode } from "@zoneflow/renderer-dom";

export function extendSelectionBoundsForPathRows(params: {
  bounds: Rect;
  zones: readonly (Pick<ZoneVisualNode, "rect" | "pathRowsHeight"> | undefined)[];
  camera: CameraState;
  buttonOutset: number;
}): Rect {
  const { bounds, zones, camera, buttonOutset } = params;
  let bottom = bounds.y + bounds.height;
  for (const zone of zones) {
    if (!zone?.pathRowsHeight) continue;
    const rowsEnd = zone.rect.y + zone.rect.height + zone.pathRowsHeight;
    bottom = Math.max(bottom, camera.y + rowsEnd * camera.zoom + buttonOutset);
  }
  return { ...bounds, height: bottom - bounds.y };
}
