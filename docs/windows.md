# Windows

The [README](../README.md#install-on-windows) has the installation steps. This page covers the rest.

## Commands

`install.cmd` and `uninstall.cmd` run `setup.mjs`, which can also be used directly:

| Command | What it does |
|---|---|
| `node setup.mjs install` | Copy to `%USERPROFILE%\.zen-mcp`, start the daemon, register `zen-ext` |
| `… install --no-input` | Ask nothing. Every optional part is off unless its flag is given: `--advanced`, `--nav-memory`, `--autostart`, `--default-browser` |
| `… install --port 8770` | Use another port. Set the same one in the extension's Preferences |
| `node setup.mjs uninstall [--purge]` | Remove it. `--purge` also deletes `%USERPROFILE%\.config\zen-mcp` (token, settings, navigation memory) |
| `node setup.mjs token` | Copy the token, kept out of the clipboard history |

An existing `zen-ext` that points somewhere else is never replaced without a yes.

## Update

Extract the new zip and run its `install.cmd`. If the notes say the extension changed, sign and install it again. `sign-extension.cmd` reuses your extension id (`%USERPROFILE%\.config\zen-mcp\extension-id`), so Zen updates the installed copy and keeps its settings.

If you signed before with an id of your own, write it in that file first, or pass it once: `node sign.mjs --id "your-id@example" --source extension --out signed`.

## Turn on the opt-in tools later

`evaluate_script`, `run_script` and the cookie and storage tools are not registered unless `ZEN_MCP_ENABLE` names their group. Run `install.cmd` again and answer yes, or register the server with only the groups you want:

```powershell
claude mcp remove zen-ext -s user
claude mcp add zen-ext -s user -e ZEN_MCP_ENABLE=evaluate -e ZEN_MCP_NAV_MEMORY=0 -- node "$HOME\.zen-mcp\app\server\dist\index.js" --port 8766 --start-daemon
```

Groups: `evaluate`, `script`, `cookies`, `storage`. `script` can run code on your PC. `ZEN_MCP_NAV_MEMORY=0` keeps navigation memory off; leave it out to turn it on.

## `fill_secret`

Store the value in the Windows Credential Manager. `cmdkey` asks for it, so it stays out of your command history:

```powershell
cmdkey /generic:zen-mcp:EXAMPLE_PASSWORD /user:zen-mcp /pass
```

Then bind the name to the exact hosts it may be typed into, in `%USERPROFILE%\.config\zen-mcp\secrets.json`:

```json
{ "secrets": { "EXAMPLE_PASSWORD": ["app.example.com"] } }
```

Delete it with `cmdkey /delete:zen-mcp:EXAMPLE_PASSWORD`.

## How the daemon starts

The installer registers the server with `--start-daemon`: if nothing listens on the port, the MCP server starts the daemon detached, without a window. It keeps running after the session ends. Its log is `%USERPROFILE%\.config\zen-mcp\daemon.log`. The optional startup shortcut runs the same thing when you sign in to Windows.

Everything is under `%USERPROFILE%` rather than `AppData` because Windows gives Claude's desktop app a private copy of `AppData`, so files it installed there would be invisible to other programs. For the same reason, run `install.cmd` yourself if you want the startup shortcut.

## Build from source

```powershell
git clone https://github.com/kkshiiit/zen-mcp.git
cd zen-mcp
npm ci
npm test
npm run package:windows
```

`npm test` needs `sh`, which comes with Git for Windows. The result is `build\zen-mcp-windows-X.Y.Z.zip`. `npm run extension:sign` signs from the repository.

`web-ext`, Mozilla's signing tool, is not a dependency: `npx` fetches the exact version named in `extension/scripts/sign.mjs` only when you sign. Its own dependency tree has open advisories (denial of service while parsing hostile HTML or patterns); it only ever reads this extension's files. Those dependencies are not pinned and run with your Mozilla keys in their environment, so revoke the keys after signing if you will not sign again soon.
