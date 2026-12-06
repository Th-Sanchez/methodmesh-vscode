param(
    [switch]$BundleJar
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot

try {
    if ($BundleJar) {
        $jarSrc = Join-Path $RepoRoot "..\methodmesh-api\target\methodmesh-standalone.jar"
        if (-not (Test-Path $jarSrc)) {
            throw "Standalone JAR not found at $jarSrc. Run methodmesh-api/scripts/build-standalone.ps1 first."
        }
        $backendDir = Join-Path $RepoRoot "backend"
        New-Item -ItemType Directory -Force -Path $backendDir | Out-Null
        Copy-Item -Force $jarSrc (Join-Path $backendDir "methodmesh-standalone.jar")
        Write-Host "Bundled methodmesh-standalone.jar into backend/"
    }

    npm.cmd run compile
    if ($LASTEXITCODE -ne 0) {
        throw "TypeScript compile failed"
    }

    npx.cmd --yes @vscode/vsce package --allow-missing-repository
    if ($LASTEXITCODE -ne 0) {
        throw "vsce package failed"
    }

    Write-Host "VSIX packaged successfully."
} finally {
    Pop-Location
}
