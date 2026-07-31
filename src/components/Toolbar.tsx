// Barra de ferramentas do workstation: toggles de overlay (malha/micro-malha/terços/
// quintos/rótulos), opacidade da malha, tema claro↔escuro e modo apresentação.

import { useUi } from "../store/ui";
import { useEditor } from "../store/editor";

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button className={`tool ${on ? "on" : ""}`} onClick={onClick} aria-pressed={on}>
      {children}
    </button>
  );
}

export function Toolbar() {
  const ui = useUi();
  const editorActive = useEditor((s) => s.active);
  const setEditorActive = useEditor((s) => s.setActive);
  return (
    <div className="toolbar">
      <div className="toolbar-group">
        <Toggle on={editorActive} onClick={() => setEditorActive(!editorActive)}>
          {editorActive ? "◀ Análise" : "Editor ✦"}
        </Toggle>
      </div>
      <div className="toolbar-group">
        <Toggle on={ui.showMesh} onClick={() => ui.set({ showMesh: !ui.showMesh })}>Malha</Toggle>
        <Toggle on={ui.showTesselation} onClick={() => ui.set({ showTesselation: !ui.showTesselation })}>
          Micro-malha
        </Toggle>
        <Toggle on={ui.showThirds} onClick={() => ui.set({ showThirds: !ui.showThirds })}>Terços</Toggle>
        <Toggle on={ui.showFifths} onClick={() => ui.set({ showFifths: !ui.showFifths })}>Quintos</Toggle>
        <Toggle on={ui.showBands} onClick={() => ui.set({ showBands: !ui.showBands })}>Faixas ref.</Toggle>
        <Toggle on={ui.showLabels} onClick={() => ui.set({ showLabels: !ui.showLabels })}>Rótulos</Toggle>
      </div>

      <div className="toolbar-group">
        <label className="opacity">
          <span className="opacity-cap">Opacidade da malha</span>
          <input
            type="range"
            min={0.2}
            max={1}
            step={0.05}
            value={ui.meshOpacity}
            onChange={(e) => ui.set({ meshOpacity: Number(e.target.value) })}
          />
          <span>{Math.round(ui.meshOpacity * 100)}%</span>
        </label>
      </div>

      <div className="toolbar-group right">
        <button className="tool" onClick={() => ui.setSettingsOpen(true)}>⚙ Procedimentos</button>
        <Toggle on={ui.presentationMode} onClick={ui.togglePresentation}>Apresentação</Toggle>
      </div>
    </div>
  );
}
