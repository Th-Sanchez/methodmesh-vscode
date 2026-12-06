# methodmesh-vscode

Extensão oficial do **MethodMesh** para **Visual Studio Code**, embutindo o canvas espacial de exploração de código **Java / Kotlin / Spring** diretamente em uma Webview com navegação bidirecional para o editor.

## Recursos

- **Command Palette (`MethodMesh: Open Spatial Explorer`):** inicia automaticamente o backend local (`methodmesh-standalone.jar`) numa porta livre para o workspace aberto e encerra o processo ao fechar o VS Code.
- **Clique direito → "Explore in MethodMesh" (`Ctrl+Alt+M`):** disponível em arquivos `.java` e `.kt`, abre instantaneamente no canvas o método sob o cursor.
- **Jump-to-Source bidirecional (`postMessage`):** clicar em "Abrir na IDE" em qualquer nó ou no Type Inspector navega direto para o arquivo e linha exata dentro do VS Code.

## Desenvolvimento e Empacotamento (`.vsix`)

1. Gere o JAR standalone (backend + frontend embutido):
   ```powershell
   ..\methodmesh-api\scripts\build-standalone.ps1
   ```
2. Instale dependências e compile a extensão:
   ```powershell
   npm install
   npm run compile
   ```
3. (Opcional) Para embutir o JAR na extensão antes de empacotar o `.vsix`, copie `..\methodmesh-api\target\methodmesh-standalone.jar` para `backend\methodmesh-standalone.jar` e execute:
   ```powershell
   npm run package
   ```
4. Pressione `F5` no VS Code (Extension Development Host) ou instale o `.vsix` gerado via **Extensions → `...` → Install from VSIX...**.

## Configurações

- `methodmesh.jarPath`: caminho opcional para `methodmesh-standalone.jar` (se vazio, detecta automaticamente `backend/methodmesh-standalone.jar`, `METHODMESH_JAR` ou `../methodmesh-api/target/methodmesh-standalone.jar`).
- `methodmesh.javaPath`: executável Java 21+ (padrão `java`).
