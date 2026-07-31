// Undo/redo por AÇÃO no editor: dabs de um mesmo traço de pincel (mesmo `group`)
// entram e saem da pilha JUNTOS — desfazer um traço de N dabs é 1 clique, não N.
// Edições sem grupo (arrastes de ponto, nudges) seguem 1-a-1 como antes.

import { beforeEach, describe, expect, it } from "vitest";
import { useEditor } from "../src/store/editor";
import type { GeometricEdit } from "../src/types";

const push = (id: string, group?: string): GeometricEdit => ({
  id,
  type: "push",
  cx: 0.5,
  cy: 0.5,
  dx: 0.01,
  dy: 0,
  radius: 0.1,
  group,
});

describe("store/editor — undo/redo por grupo (traço de pincel)", () => {
  beforeEach(() => {
    useEditor.getState().clear();
  });

  it("desfaz um traço inteiro (3 dabs do mesmo grupo) em um único undo", () => {
    const s = useEditor.getState();
    s.addEdit(push("a"));
    s.addEdit(push("b1", "g1"));
    s.addEdit(push("b2", "g1"));
    s.addEdit(push("b3", "g1"));
    useEditor.getState().undo();
    expect(useEditor.getState().edits.map((e) => e.id)).toEqual(["a"]);
  });

  it("refaz o traço inteiro na ordem original", () => {
    const s = useEditor.getState();
    s.addEdit(push("b1", "g1"));
    s.addEdit(push("b2", "g1"));
    useEditor.getState().undo();
    expect(useEditor.getState().edits).toHaveLength(0);
    useEditor.getState().redoLast();
    expect(useEditor.getState().edits.map((e) => e.id)).toEqual(["b1", "b2"]);
  });

  it("edições sem grupo continuam desfazendo uma a uma", () => {
    const s = useEditor.getState();
    s.addEdit(push("a"));
    s.addEdit(push("b"));
    useEditor.getState().undo();
    expect(useEditor.getState().edits.map((e) => e.id)).toEqual(["a"]);
  });

  it("grupos distintos não se misturam no undo", () => {
    const s = useEditor.getState();
    s.addEdit(push("a1", "g1"));
    s.addEdit(push("a2", "g1"));
    s.addEdit(push("b1", "g2"));
    s.addEdit(push("b2", "g2"));
    useEditor.getState().undo();
    expect(useEditor.getState().edits.map((e) => e.id)).toEqual(["a1", "a2"]);
    useEditor.getState().undo();
    expect(useEditor.getState().edits).toHaveLength(0);
  });
});
