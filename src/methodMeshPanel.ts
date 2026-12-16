import * as path from 'path';
import * as vscode from 'vscode';

interface OpenAtTarget {
  filePath: string;
  line: number;
}

export class MethodMeshPanel {
  private static currentPanel: MethodMeshPanel | undefined;

  private readonly panel: vscode.WebviewPanel;
  private readonly workspaceRoot: string;
  private readonly themeChangeDisposable: vscode.Disposable;
  private isWebviewReady = false;
  private pendingTarget: OpenAtTarget | null = null;

  private constructor(
    panel: vscode.WebviewPanel,
    private readonly baseUrl: string,
    workspaceRoot: string,
    initialTarget?: OpenAtTarget,
  ) {
    this.panel = panel;
    this.workspaceRoot = workspaceRoot;
    this.pendingTarget = initialTarget ?? null;

    this.panel.webview.html = this.buildWebviewHtml(baseUrl, initialTarget);

    this.panel.webview.onDidReceiveMessage((msg: unknown) => {
      void this.handleMessage(msg);
    });

    this.themeChangeDisposable = vscode.window.onDidChangeActiveColorTheme((colorTheme) => {
      const theme = this.resolveIdeTheme(colorTheme);
      void this.panel.webview.postMessage({ type: 'methodmesh:theme', theme });
    });

    this.panel.onDidDispose(() => {
      this.themeChangeDisposable.dispose();
      MethodMeshPanel.currentPanel = undefined;
    });
  }

  private resolveIdeTheme(colorTheme: vscode.ColorTheme = vscode.window.activeColorTheme): 'dark' | 'light' {
    return colorTheme.kind === vscode.ColorThemeKind.Light ||
      colorTheme.kind === vscode.ColorThemeKind.HighContrastLight
      ? 'light'
      : 'dark';
  }

  public static createOrShow(
    baseUrl: string,
    workspaceRoot: string,
    target?: OpenAtTarget,
  ): MethodMeshPanel {
    if (MethodMeshPanel.currentPanel) {
      MethodMeshPanel.currentPanel.panel.reveal(vscode.ViewColumn.Beside);
      if (target) {
        MethodMeshPanel.currentPanel.openAtLocation(target);
      }
      return MethodMeshPanel.currentPanel;
    }

    const panel = vscode.window.createWebviewPanel(
      'methodMeshExplorer',
      'MethodMesh',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      },
    );

    MethodMeshPanel.currentPanel = new MethodMeshPanel(panel, baseUrl, workspaceRoot, target);
    return MethodMeshPanel.currentPanel;
  }

  public openAtLocation(target: OpenAtTarget): void {
    if (!this.isWebviewReady) {
      this.pendingTarget = target;
      return;
    }
    void this.panel.webview.postMessage({
      type: 'methodmesh:openAt',
      filePath: target.filePath,
      line: target.line,
    });
  }

  private async handleMessage(raw: unknown): Promise<void> {
    if (!raw || typeof raw !== 'object') {
      return;
    }
    const msg = raw as { type?: string; filePath?: string; line?: number };

    if (msg.type === 'methodmesh:ready') {
      this.isWebviewReady = true;
      void this.panel.webview.postMessage({
        type: 'methodmesh:theme',
        theme: this.resolveIdeTheme(),
      });
      if (this.pendingTarget) {
        const next = this.pendingTarget;
        this.pendingTarget = null;
        this.openAtLocation(next);
      }
      return;
    }

    if (msg.type === 'methodmesh:openFile' && typeof msg.filePath === 'string') {
      const targetPath = path.isAbsolute(msg.filePath)
        ? msg.filePath
        : path.join(this.workspaceRoot, msg.filePath);
      const uri = vscode.Uri.file(targetPath);
      try {
        const doc = await vscode.workspace.openTextDocument(uri);
        const editor = await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        const zeroLine = Math.max(0, (msg.line ?? 1) - 1);
        const pos = new vscode.Position(Math.min(zeroLine, Math.max(0, doc.lineCount - 1)), 0);
        editor.selection = new vscode.Selection(pos, pos);
        editor.revealRange(new vscode.Range(pos, pos), vscode.TextEditorRevealType.InCenter);
      } catch (err) {
        void vscode.window.showErrorMessage(
          `MethodMesh: não foi possível abrir ${msg.filePath}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }

  private buildWebviewHtml(baseUrl: string, initialTarget?: OpenAtTarget): string {
    const initialTheme = this.resolveIdeTheme();
    const bgHex = initialTheme === 'light' ? '#F4F5F7' : '#08090A';
    const iframeUrl = initialTarget
      ? `${baseUrl}/?openFile=${encodeURIComponent(initialTarget.filePath)}&openLine=${initialTarget.line}&theme=${initialTheme}`
      : `${baseUrl}/?theme=${initialTheme}`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MethodMesh</title>
  <style>
    html, body, iframe {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      border: 0;
      overflow: hidden;
      background: ${bgHex};
    }
  </style>
</head>
<body>
  <iframe id="mm-frame" src="${iframeUrl}" allow="clipboard-read; clipboard-write"></iframe>
  <script>
    const vscode = acquireVsCodeApi();
    const frame = document.getElementById('mm-frame');

    frame.addEventListener('load', () => {
      vscode.postMessage({ type: 'methodmesh:ready' });
    });

    window.addEventListener('message', (event) => {
      const data = event.data;
      if (!data || typeof data !== 'object') return;
      if (data.type === 'methodmesh:openFile') {
        vscode.postMessage(data);
      } else if ((data.type === 'methodmesh:openAt' || data.type === 'methodmesh:theme') && frame.contentWindow) {
        frame.contentWindow.postMessage(data, '*');
      }
    });
  </script>
</body>
</html>`;
  }
}
