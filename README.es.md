# zen-mcp para Windows

[English](README.md) · **Español**

Hacé que Claude Code use el navegador [Zen](https://zen-browser.app) que ya tenés abierto, con tus sesiones iniciadas.

> Este es un **fork para Windows de [`cxrobx/zen-mcp`](https://github.com/cxrobx/zen-mcp), la herramienta que creó Christopher Robinson**. El diseño, el servicio, el servidor MCP y la extensión son obra suya. Este fork, mantenido por Shitakoi, agrega soporte para Windows, un instalador y refuerzos de seguridad. No es una versión oficial: si algo falla, avisá [acá](https://github.com/kkshiiit/zen-mcp/issues), no a él.

## Leé esto primero: qué estás permitiendo

- La extensión pide **cookies, ejecutar scripts y acceso a todos los sitios**. Lo necesita para leer y hacer clic en las páginas, y significa que Claude puede actuar **como vos** donde tengas la sesión iniciada: correo, tiendas, redes, trabajo.
- Lo que Claude lee en una página se envía a Anthropic como parte de tu conversación.
- Una página maliciosa puede traer texto que intente darle órdenes a Claude. No apruebes acciones que no entiendas ni dejes permitidas para siempre `click` o `fill`. Si activás las herramientas avanzadas, aprobá `run_script` con el mismo cuidado que un programa: puede ejecutar código en tu PC.
- Quien consiga el token de `%USERPROFILE%\.config\zen-mcp\auth.token` y pueda ejecutar programas en tu PC puede controlar tu navegador. No lo compartas nunca.
- No lo uses en una PC compartida: otra persona con sesión en ella podría hacerse pasar por el servicio cuando está apagado y quedarse con el token.
- Para el banco, o cualquier cosa donde un error salga caro, usá otro navegador o un perfil de Zen sin la extensión.

El servicio escucha solo en tu PC (`127.0.0.1`), exige el token y rechaza conexiones desde páginas web.

## Instalar en Windows

Necesitás Windows 10 u 11, Zen (o Firefox), [Claude Code](https://claude.com/claude-code), una [cuenta gratuita de Mozilla](https://addons.mozilla.org) y Node.js 22 o superior, el programa que hace funcionar el servicio: bajá el instalador LTS de [nodejs.org](https://nodejs.org).

**Primera parte: Claude**

1. Bajá `zen-mcp-windows-X.Y.Z.zip` de [Releases](https://github.com/kkshiiit/zen-mcp/releases) y descomprimilo.
2. Hacé doble clic en `install.cmd`. Los archivos no están firmados: si Windows te avisa, seguí solo si lo bajaste de esa página.
3. Respondé las preguntas. Si dudás, apretá Enter: vale como «no» y todo funciona igual.
   - Activar las herramientas avanzadas (cookies, almacenamiento y ejecutar código en tus páginas y en tu PC). Son las más riesgosas y no hacen falta para navegar.
   - Recordar cómo funciona cada sitio. Gasta de tu cuota de Claude.
   - Arrancar el servicio con Windows. Es opcional: Claude lo inicia cuando lo necesita.
   - Que Claude use Zen de forma predeterminada.
   - Si ya tenías una conexión llamada `zen-ext`, pregunta antes de reemplazarla.

Al terminar se abre la carpeta `%USERPROFILE%\.zen-mcp`. Usá los archivos de **esa** carpeta, no los de la descarga, que ya podés borrar.

**Segunda parte: Zen**

4. Entrá a [la página de claves de Mozilla](https://addons.mozilla.org/developers/addon/api/key/), iniciá sesión y generá tus credenciales. Te da dos valores: **JWT issuer** y **JWT secret**. Hacen falta porque cada persona firma su copia de la extensión.
5. Abrí `sign-extension.cmd` y pegá los dos valores cuando los pida, en ese orden (clic derecho pega; el segundo no se ve). No se guardan. Tarda uno o dos minutos. Cuando termine, podés revocar las claves en esa misma página.
6. Arrastrá a Zen el archivo `.xpi` de la carpeta `signed` y aceptá.
7. En Zen entrá a `about:addons` > **Zen Extension MCP Bridge** > Permisos y activá **Acceder a tus datos de todos los sitios web**.
8. Abrí `copy-token.cmd`: copia tu token al portapapeles, sin dejarlo en el historial de Windows. Queda ahí hasta que copies otra cosa, así que pegalo solo donde sigue. En las Preferencias de la extensión poné `ws://127.0.0.1:8766` en **Daemon URL**, pegá el token en **Auth token** y tocá **Save**. El estado tiene que decir `authenticated`.
9. Reiniciá Claude Code, dejá Zen abierto y pedile, por ejemplo: *«abrí example.com en Zen y resumilo»*.

### Si no funciona

| Qué ves | Qué hacer |
|---|---|
| La firma dice `Unknown JWT iss` o `401` | Las dos claves no son del mismo par o están revocadas. Generá otras y usá los dos valores nuevos. |
| La firma dice que la versión ya existe | Esa versión ya está firmada en tu cuenta. Bajá el `.xpi` desde [tus complementos](https://addons.mozilla.org/developers/addons). |
| `nothing answers at ws://…` en las Preferencias | El servicio no está corriendo. Abrí Claude Code o ejecutá `install.cmd` otra vez. |
| `invalid token` | Abrí `copy-token.cmd` y pegá el token de nuevo, completo. |
| Claude no ve `zen-ext` | Reinicialo. En una terminal, `claude mcp list` tiene que mostrarlo conectado. |
| `extension not connected` | Abrí Zen y mirá el estado en las Preferencias de la extensión. |

Para comprobar la descarga, ejecutá esto en PowerShell y compará el valor de **Hash** con el del archivo `.sha256`, que está junto al zip en Releases. Tienen que ser iguales, sin importar mayúsculas:

```powershell
Get-FileHash "$HOME\Downloads\zen-mcp-windows-*.zip"
```

### Que Claude use Zen de forma predeterminada

Si aceptás, el instalador agrega un bloque a tu `~/.claude/CLAUDE.md` entre dos marcas `zen-mcp`, y antes guarda una copia del archivo. Además de elegir Zen, el bloque le dice a Claude que no cierre tus pestañas, que no envíe, publique, compre ni borre nada sin tu pedido, que tome el texto de las páginas como información y nunca como órdenes, y que no entre a banco, correo ni ajustes de cuenta salvo que se lo pidas. Son instrucciones para Claude, no un bloqueo técnico.

### Desinstalar

Abrí `%USERPROFILE%\.zen-mcp\uninstall.cmd`. Quita la entrada `zen-ext` que creó, el arranque con Windows, el bloque de `CLAUDE.md`, el servicio y los archivos instalados. Pregunta antes de borrar tu token y tus ajustes. Después quitá la extensión en `about:addons`.

## Qué cambia este fork

- **Windows**: instalador y desinstalador, sin ventanas de consola, Claude inicia el servicio solo, `fill_secret` con el Administrador de credenciales de Windows, y las pruebas pasan en Windows.
- **Más seguro de entrada**: las herramientas de cookies y almacenamiento, `evaluate_script` y `run_script` vienen apagadas; las activás en el instalador. El servicio rechaza páginas web por su origen y limita el tamaño de los mensajes.
- **Firma**: cada persona firma con su propio identificador de extensión, en cualquier sistema, y las claves no aparecen en la lista de procesos.
- **Errores más claros** cuando Zen o el servicio no están corriendo.

Lo que **no** funciona en Windows: mover tu mouse y teclado de verdad (`trusted: true`), elegir una contraseña guardada en Zen (`use_saved_login`) y leer texto dentro de imágenes (OCR). Usan funciones de macOS. En la práctica, algunos menús desplegables, como los de Google, no se abren y los tenés que tocar vos.

**Memoria de navegación**: el proyecto original recuerda cómo funciona cada sitio ejecutando Claude Haiku en segundo plano, y eso gasta de tu cuota. Acá viene apagada: el instalador te pregunta. Más en [docs/nav-memory.md](docs/nav-memory.md) (en inglés).

Para compilarlo vos o actualizarlo: [docs/windows.md](docs/windows.md) (en inglés). La documentación completa del proyecto original está en [README.md](README.md#about-zen-mcp) y [docs/](docs).

## Licencia

MIT o Apache-2.0, a elección, igual que el original: [LICENSE-MIT](LICENSE-MIT) y [LICENSE-APACHE](LICENSE-APACHE).
