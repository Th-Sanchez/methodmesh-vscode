import { spawn, type ChildProcess } from 'child_process';
import * as fs from 'fs';
import * as http from 'http';
import * as net from 'net';
import * as path from 'path';
import * as vscode from 'vscode';

export class MethodMeshBackendManager implements vscode.Disposable {
  private process: ChildProcess | null = null;
  private port: number | null = null;
  private startedProjectRoot: string | null = null;
  private startingPromise: Promise<string> | null = null;
  private readonly output: vscode.OutputChannel;

  constructor(private readonly extensionPath: string) {
    this.output = vscode.window.createOutputChannel('MethodMesh');
  }

  public async ensureStarted(workspaceRoot: string): Promise<string> {
    if (this.process && this.port && this.startedProjectRoot === workspaceRoot) {
      return `http://127.0.0.1:${this.port}`;
    }

    if (this.startingPromise) {
      return this.startingPromise;
    }

    this.startingPromise = this.startInternal(workspaceRoot).finally(() => {
      this.startingPromise = null;
    });
    return this.startingPromise;
  }

  private async startInternal(workspaceRoot: string): Promise<string> {
    this.stop();

    const jarPath = this.resolveJarPath(workspaceRoot);
    if (!jarPath) {
      throw new Error(
        'methodmesh-standalone.jar não encontrado. Configure "methodmesh.jarPath", defina METHODMESH_JAR ou gere o JAR com build-standalone.',
      );
    }

    const config = vscode.workspace.getConfiguration('methodmesh');
    const javaBin = (config.get<string>('javaPath') || 'java').trim() || 'java';
    const port = await findFreePort();

    this.output.appendLine(`[MethodMesh] Starting backend on port ${port} for ${workspaceRoot}`);
    this.output.appendLine(`[MethodMesh] JAR: ${jarPath}`);

    const child = spawn(
      javaBin,
      [
        '-jar',
        jarPath,
        `--server.port=${port}`,
        `--methodmesh.project=${workspaceRoot}`,
        '--methodmesh.open-browser=false',
      ],
      {
        cwd: workspaceRoot,
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );

    child.stdout.on('data', (chunk: Buffer) => {
      this.output.append(chunk.toString());
    });
    child.stderr.on('data', (chunk: Buffer) => {
      this.output.append(chunk.toString());
    });
    child.on('exit', (code) => {
      this.output.appendLine(`[MethodMesh] Backend exited with code ${code ?? 'null'}`);
      if (this.process === child) {
        this.process = null;
        this.port = null;
        this.startedProjectRoot = null;
      }
    });

    this.process = child;
    this.port = port;
    this.startedProjectRoot = workspaceRoot;

    const baseUrl = `http://127.0.0.1:${port}`;
    await waitForHealth(baseUrl, 25000);
    this.output.appendLine(`[MethodMesh] Backend ready at ${baseUrl}`);
    return baseUrl;
  }

  private resolveJarPath(workspaceRoot: string): string | null {
    const config = vscode.workspace.getConfiguration('methodmesh');
    const configured = (config.get<string>('jarPath') || '').trim();
    const candidates = [
      configured,
      (process.env.METHODMESH_JAR || '').trim(),
      path.join(this.extensionPath, 'backend', 'methodmesh-standalone.jar'),
      path.join(this.extensionPath, '..', 'methodmesh-api', 'target', 'methodmesh-standalone.jar'),
      path.join(workspaceRoot, 'methodmesh-api', 'target', 'methodmesh-standalone.jar'),
    ];

    for (const candidate of candidates) {
      if (candidate && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
    return null;
  }

  public stop(): void {
    if (this.process) {
      try {
        this.process.kill();
      } catch {
        // Ignore kill failures
      }
      this.process = null;
      this.port = null;
      this.startedProjectRoot = null;
    }
  }

  public dispose(): void {
    this.stop();
    this.output.dispose();
  }
}

function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('Failed to allocate a free local TCP port'));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await checkHealthOnce(`${baseUrl}/api/health`);
    if (ok) {
      return;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Tempo limite aguardando o backend MethodMesh em ${baseUrl}/api/health`);
}

function checkHealthOnce(url: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('error', () => resolve(false));
    req.setTimeout(1500, () => {
      req.destroy();
      resolve(false);
    });
  });
}
