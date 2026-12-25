import { existsSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";

export interface ProjectWatcherHandle {
  projectDir: string;
  close(): void;
}

const IGNORED_SEGMENTS = new Set([".git", "node_modules", "dist", "build", ".koma"]);
const WATCHED_ROOTS = ["scripts", "assets", "scenes"] as const;

/**
 * 監視対象外の一時ファイル・隠しファイル・ビルド生成物かどうかを判定する。
 */
export function isIgnoredWatchPath(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!normalized) {
    return true;
  }

  const segments = normalized.split("/");
  for (const seg of segments) {
    if (!seg || seg.startsWith(".") || IGNORED_SEGMENTS.has(seg)) {
      return true;
    }
  }

  const fileName = segments[segments.length - 1] ?? "";
  if (
    fileName.endsWith(".tmp") ||
    fileName.endsWith(".swp") ||
    fileName.endsWith("~") ||
    fileName.endsWith(".crdownload")
  ) {
    return true;
  }

  return false;
}

/**
 * プロジェクトディレクトリ内の変更を監視し、デバウンスして相対パス一覧を通知する。
 */
export function createProjectWatcher(
  projectDir: string,
  onChange: (changedPaths: string[]) => void,
  debounceMs = 150,
): ProjectWatcherHandle {
  const watchers: FSWatcher[] = [];
  const pendingPaths = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;

  const flush = () => {
    timer = null;
    if (closed || pendingPaths.size === 0) {
      pendingPaths.clear();
      return;
    }
    const paths = Array.from(pendingPaths).sort();
    pendingPaths.clear();
    onChange(paths);
  };

  const schedule = (relPath: string) => {
    if (closed) return;
    const normalized = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
    if (isIgnoredWatchPath(normalized)) {
      return;
    }
    pendingPaths.add(normalized);
    if (timer) {
      clearTimeout(timer);
    }
    timer = setTimeout(flush, debounceMs);
  };

  try {
    const rootWatcher = watch(projectDir, { recursive: true }, (_eventType, filename) => {
      if (typeof filename === "string" && filename.length > 0) {
        schedule(filename);
      }
    });
    rootWatcher.on("error", () => {
      // ディレクトリ削除等で監視エラーが起きてもクラッシュさせない
    });
    watchers.push(rootWatcher);
  } catch {
    // recursive: true が未対応な環境向けのフォールバック
    for (const sub of WATCHED_ROOTS) {
      const subDir = join(projectDir, sub);
      if (!existsSync(subDir)) continue;
      try {
        const subWatcher = watch(subDir, (_eventType, filename) => {
          if (typeof filename === "string" && filename.length > 0) {
            schedule(`${sub}/${filename}`);
          }
        });
        subWatcher.on("error", () => {});
        watchers.push(subWatcher);
      } catch {
        // 無視
      }
    }
  }

  return {
    projectDir,
    close() {
      if (closed) return;
      closed = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      pendingPaths.clear();
      for (const w of watchers) {
        try {
          w.close();
        } catch {
          // 無視
        }
      }
      watchers.length = 0;
    },
  };
}

let activeWatcher: ProjectWatcherHandle | null = null;

/**
 * 既存の監視を停止し、指定されたプロジェクトの監視を開始する。
 */
export function startWatchingProject(
  projectDir: string,
  onChange: (changedPaths: string[]) => void,
  debounceMs = 150,
): ProjectWatcherHandle {
  stopWatchingProject();
  activeWatcher = createProjectWatcher(projectDir, onChange, debounceMs);
  return activeWatcher;
}

/**
 * 現在アクティブなプロジェクト監視を停止する。
 */
export function stopWatchingProject(): void {
  if (activeWatcher) {
    activeWatcher.close();
    activeWatcher = null;
  }
}
