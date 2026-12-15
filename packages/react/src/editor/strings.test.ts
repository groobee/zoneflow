import { describe, expect, it } from "vitest";
import {
  formatDeleteSelectionLabel,
  formatDeleteTargetLabel,
  getHelpPanelBody,
  getZoneflowEditorStrings,
} from "./strings";

describe("getHelpPanelBody", () => {
  it("panOnBackgroundDrag 꺼짐 — 빈 캔버스 드래그는 올가미", () => {
    const body = getHelpPanelBody(getZoneflowEditorStrings("ko"), false);
    expect(body).toContain("빈 캔버스를 드래그하면 올가미 선택이 됩니다.");
    expect(body).not.toContain("화면이 이동");
  });

  it("panOnBackgroundDrag 켜짐 — 화면 이동, 수정키 드래그는 올가미", () => {
    const body = getHelpPanelBody(getZoneflowEditorStrings("ko"), true);
    expect(body).toContain("화면이 이동합니다");
    expect(body).toContain("Shift/Ctrl/⌘");
    expect(body).not.toContain("빈 캔버스를 드래그하면 올가미");
  });

  it("en 도 같은 규칙", () => {
    const strings = getZoneflowEditorStrings("en");
    expect(getHelpPanelBody(strings, false)).toContain("Drag empty canvas space to marquee-select");
    expect(getHelpPanelBody(strings, true)).toContain("pan the view");
  });
});

it("한국어 명칭은 편집기별로 적용되고 기본값과 작성한 이름을 보존한다", () => {
  const step = getZoneflowEditorStrings("ko", "스텝");
  expect(getHelpPanelBody(step, true)).toContain("스텝을 드래그");
  expect(step.selectionToolbar.sameParentOnlyHint).toContain("스텝들만");
  expect(getZoneflowEditorStrings("ko").helpPanel.body).toContain("존을 드래그");
  expect(getZoneflowEditorStrings("ko", "노드").helpPanel.body).toContain("노드를");
  expect(getZoneflowEditorStrings("en", "스텝")).toBe(getZoneflowEditorStrings("en"));
  const dialog = step.deleteDialog;
  const target = { kind: "zone", label: "존 스탭" } as const;
  expect(formatDeleteTargetLabel("ko", target, dialog)).toBe('스텝 "존 스탭"');
  expect(formatDeleteTargetLabel("ko", target)).toBe('존 "존 스탭"');
  const p = { locale: "ko", count: 2, dialog } as const;
  expect(formatDeleteSelectionLabel({ ...p, kind: "zone" })).toBe("스텝 2개");
  expect(formatDeleteSelectionLabel({ ...p, kind: "path" })).toBe("패스 2개");
});
