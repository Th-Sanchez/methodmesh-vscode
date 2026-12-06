import * as path from 'path';
import * as vscode from 'vscode';
import { MethodMeshBackendManager } from './backendManager';
import { MethodMeshPanel } from './methodMeshPanel';

let backendManager: MethodMeshBackendManager | null = null;

export function activate(context: vscode.ExtensionContext): void {
  backendManager = new MethodMeshBackendManager(
    context.extensionPath,
    context.globalStorageUri.fsPath,
  );
  context.subscriptions.push(backendManager);

  const openExplorerCmd = vscode.commands.registerCommand('methodmesh.openExplorer', async () => {
    const workspaceRoot = getWorkspaceRoot();
    if (!workspaceRoot || !backendManager) {
      void vscode.window.showWarningMessage(
        'MethodMesh: abra uma pasta/workspace Java ou Kotlin antes de iniciar o explorador.',
      );
      return;
    }

    try {
      const baseUrl = await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Iniciando MethodMesh...',
          cancellable: false,
        },
        () => backendManager!.ensureStarted(workspaceRoot),
      );
      MethodMeshPanel.createOrShow(baseUrl, workspaceRoot);
    } catch (err) {
      void vscode.window.showErrorMessage(
        err instanceof Error ? err.message : 'Erro ao iniciar backend MethodMesh',
      );
    }
  });

  const exploreAtCursorCmd = vscode.commands.registerCommand(
    'methodmesh.exploreAtCursor',
    async () => {
      const editor = vscode.window.activeTextEditor;
      const workspaceRoot = getWorkspaceRoot();
      if (!editor || !workspaceRoot || !backendManager) {
        void vscode.window.showWarningMessage(
          'MethodMesh: abra um arquivo Java ou Kotlin dentro de um workspace.',
        );
        return;
      }

      const relPath = path.relative(workspaceRoot, editor.document.uri.fsPath).replace(/\\/g, '/');
      const line = editor.selection.active.line + 1;

      try {
        const baseUrl = await vscode.window.withProgress(
          {
            location: vscode.ProgressLocation.Notification,
            title: 'Abrindo método no MethodMesh...',
            cancellable: false,
          },
          () => backendManager!.ensureStarted(workspaceRoot),
        );
        MethodMeshPanel.createOrShow(baseUrl, workspaceRoot, { filePath: relPath, line });
      } catch (err) {
        void vscode.window.showErrorMessage(
          err instanceof Error ? err.message : 'Erro ao abrir método no MethodMesh',
        );
      }
    },
  );

  context.subscriptions.push(openExplorerCmd, exploreAtCursorCmd);
}

export function deactivate(): void {
  backendManager?.dispose();
  backendManager = null;
}

function getWorkspaceRoot(): string | null {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return null;
  }
  return folders[0].uri.fsPath;
}
