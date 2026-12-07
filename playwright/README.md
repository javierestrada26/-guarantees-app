# Playwright

Todo lo relacionado con **Playwright** en este proyecto vive dentro de este directorio.
El agente debe crear aquí cualquier artefacto generado con Playwright: capturas de
pantalla, descargas del navegador, traces, videos, PDFs, scripts y configuraciones.

## MCP de Playwright

El servidor MCP `playwright` (`@playwright/mcp`) está configurado de forma local al
proyecto en `opencode.json`:

```jsonc
{
  "mcp": {
    "servers": {
      "playwright": {
        "type": "local",
        "command": ["npx.cmd", "-y", "@playwright/mcp@latest", "--output-dir", "playwright"]
      }
    }
  }
}
```

Notas:

- `npx.cmd` en lugar de `npx`: en esta máquina PowerShell bloquea `npx.ps1`
  (directiva de ejecución), así que se usa el shim `.cmd`.
- `--output-dir playwright`: los archivos con nombre automático (p. ej. una captura
  sin nombre explícito) se guardan en este directorio.
- Los archivos con **nombre explícito** se resuelven contra la raíz del workspace,
  por lo que deben llevar el prefijo `playwright/` (p. ej. `playwright/login.png`).
- Navegador por defecto: el Chrome instalado en el sistema (canal `chrome`), sin
  descargas adicionales. Para usar Edge, añade `--browser msedge` al comando.
