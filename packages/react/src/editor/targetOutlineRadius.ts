import type { MoveEditorTarget } from "@zoneflow/editor-dom";
import type { RendererFrame } from "@zoneflow/renderer-dom";
import type { ResolveTargetOutlineRadius } from "./editorRenderProps.js";

export function resolveScreenTargetOutlineRadius(
  resolveRadius: ResolveTargetOutlineRadius,
  target: MoveEditorTarget,
  { graphLayout, density }: Pick<RendererFrame["pipeline"], "graphLayout" | "density">,
  context: Pick<Parameters<ResolveTargetOutlineRadius>[0], "model" | "layoutModel" | "zoom">
): string | undefined {
  let radius: ReturnType<ResolveTargetOutlineRadius>;
  if (target.kind === "zone") {
    const zoneVisual = graphLayout.zonesById[target.zoneId];
    if (!zoneVisual) return undefined;
    radius = resolveRadius({
      ...context,
      kind: "zone",
      zoneVisual,
      density: density.zoneDensityById[target.zoneId] ?? "far",
    });
  } else {
    const pathVisual = graphLayout.pathsById[target.pathId];
    const mode = density.pathDensityById[target.pathId];
    if (target.nodeHidden || !pathVisual?.rect || !mode) return undefined;
    radius = resolveRadius({
      ...context,
      kind: "path",
      pathVisual,
      sourceZoneVisual: graphLayout.zonesById[pathVisual.sourceZoneId],
      mode,
    });
  }

  if (radius == null) return undefined;
  const corners = typeof radius === "number" || typeof radius === "string" ? [radius] : radius;
  return corners
    .map((corner) => typeof corner === "number" ? `${corner * context.zoom}px` : corner)
    .join(" ");
}
