import Editor, { loader, type OnMount } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import tsWorker from "monaco-editor/language/typescript/ts.worker?worker";
import { type ReactNode, useEffect, useRef } from "react";
import { useStudioStore } from "../stores/useStudioStore.js";
import {
  buildAutoImportEdit,
  extractKomaExportSymbols,
  isSymbolImported,
  type KomaExportSymbol,
  type KomaSymbolKind,
} from "../utils/komaAutoImport.js";

// CDN を使わず Electron ローカルバンドルで Monaco Worker を起動する
const monacoGlobal = globalThis as unknown as {
  MonacoEnvironment?: { getWorker: (moduleId: string, label: string) => Worker };
};
if (!monacoGlobal.MonacoEnvironment) {
  monacoGlobal.MonacoEnvironment = {
    getWorker(_moduleId: string, label: string): Worker {
      if (label === "typescript" || label === "javascript") {
        return new tsWorker();
      }
      return new editorWorker();
    },
  };
}

loader.config({ monaco });

let komaLibsLoaded = false;
let completionProviderRegistered = false;
let cachedExportSymbols: KomaExportSymbol[] = [];

function toMonacoCompletionKind(kind: KomaSymbolKind): monaco.languages.CompletionItemKind {
  switch (kind) {
    case "class":
      return monaco.languages.CompletionItemKind.Class;
    case "function":
      return monaco.languages.CompletionItemKind.Function;
    case "type":
      return monaco.languages.CompletionItemKind.Interface;
    default:
      return monaco.languages.CompletionItemKind.Variable;
  }
}

function ensureAutoImportCompletionRegistered(): void {
  if (completionProviderRegistered) return;
  completionProviderRegistered = true;

  monaco.languages.registerCompletionItemProvider("typescript", {
    provideCompletionItems(model, position) {
      const word = model.getWordUntilPosition(position);
      const range: monaco.IRange = {
        startLineNumber: position.lineNumber,
        endLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endColumn: word.endColumn,
      };
      const code = model.getValue();
      const suggestions: monaco.languages.CompletionItem[] = [];

      for (const sym of cachedExportSymbols) {
        if (isSymbolImported(code, sym.name, sym.module)) continue;
        const edit = buildAutoImportEdit(code, sym);
        suggestions.push({
          label: {
            label: sym.name,
            description: `auto import from "${sym.module}"`,
          },
          kind: toMonacoCompletionKind(sym.kind),
          insertText: sym.name,
          range,
          additionalTextEdits: edit ? [edit] : undefined,
        });
      }

      return { suggestions };
    },
  });
}

async function ensureKomaTypesLoaded(): Promise<void> {
  ensureAutoImportCompletionRegistered();
  if (komaLibsLoaded || !window.studioApi) return;
  komaLibsLoaded = true;

  monaco.typescript.typescriptDefaults.setCompilerOptions({
    target: monaco.typescript.ScriptTarget.ESNext,
    module: monaco.typescript.ModuleKind.ESNext,
    moduleResolution: monaco.typescript.ModuleResolutionKind.NodeJs,
    allowNonTsExtensions: true,
    strict: true,
    esModuleInterop: true,
  });

  try {
    const libs = await window.studioApi.getKomaTypes();
    for (const lib of libs) {
      monaco.typescript.typescriptDefaults.addExtraLib(lib.content, lib.filePath);
    }
    cachedExportSymbols = extractKomaExportSymbols(libs);
  } catch {
    komaLibsLoaded = false;
  }
}

export interface CodeEditorPaneProps {
  scriptPath: string;
  onSaveScript: (path: string) => Promise<void>;
}

/**
 * 中央ペイン：内蔵 Monaco Editor（`koma` 型補完・`Ctrl+S` 保存対応）
 */
export function CodeEditorPane({ scriptPath, onSaveScript }: CodeEditorPaneProps): ReactNode {
  const tab = useStudioStore((s) => s.openScripts.find((t) => t.path === scriptPath));
  const updateOpenScriptContent = useStudioStore((s) => s.updateOpenScriptContent);
  const saveRef = useRef(onSaveScript);
  saveRef.current = onSaveScript;

  useEffect(() => {
    void ensureKomaTypesLoaded();
  }, []);

  if (!tab) return null;

  const isDirty = tab.content !== tab.savedContent;

  const handleMount: OnMount = (editor, monacoInstance) => {
    editor.addCommand(monacoInstance.KeyMod.CtrlCmd | monacoInstance.KeyCode.KeyS, () => {
      void saveRef.current(scriptPath);
    });
  };

  return (
    <main className="pane pane-center">
      <div className="pane-header">
        <span>
          {scriptPath} {isDirty && <span style={{ color: "var(--warning)" }}>*未保存</span>}
        </span>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void onSaveScript(scriptPath)}
        >
          スクリプト保存 (Ctrl+S)
        </button>
      </div>
      <div style={{ flex: 1, position: "relative", minHeight: 0 }}>
        <Editor
          height="100%"
          theme="vs-dark"
          language="typescript"
          path={`file:///${scriptPath}`}
          value={tab.content}
          onChange={(value) => updateOpenScriptContent(scriptPath, value ?? "")}
          onMount={handleMount}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            tabSize: 2,
            automaticLayout: true,
            scrollBeyondLastLine: false,
          }}
        />
      </div>
    </main>
  );
}
