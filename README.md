# zen-mcp for Windows

**English** · [Español](README.es.md)

Let Claude Code use the [Zen](https://zen-browser.app) browser you already have open, with your sessions signed in.

> This is a **Windows fork of [`cxrobx/zen-mcp`](https://github.com/cxrobx/zen-mcp), the tool created by Christopher Robinson**. The design, the daemon, the MCP server and the extension are his work. This fork, maintained by Shitakoi, adds Windows support, an installer and some hardening. It is not an official version, and problems with it should be reported [here](https://github.com/kkshiiit/zen-mcp/issues), not to him.

## Read this first: what you are allowing

- The extension asks for **cookies, scripting and access to every site**. It needs that to read and click pages, and it means Claude can act **as you** wherever you are signed in: email, shops, social networks, work.
- What Claude reads on a page is sent to Anthropic as part of your conversation.
- A malicious page can contain text that tries to give Claude orders. Do not approve tool calls you do not understand, and do not allow `click` or `fill` permanently. If you turn on the advanced tools, approve `run_script` as carefully as a program: it can run code on your PC.
- Anyone who gets the token in `%USERPROFILE%\.config\zen-mcp\auth.token` and can run programs on your PC can control your browser. Never share it.
- Do not use it on a shared PC: someone else signed in to it could pose as the service while it is stopped and capture the token.
- For banking or anything you cannot afford to get wrong, use another browser or a Zen profile without the extension.

The service listens only on your own PC (`127.0.0.1`), requires the token, and rejects connections from web pages.

## Install on Windows

You need Windows 10 or 11, Zen (or Firefox), [Claude Code](https://claude.com/claude-code), a free [Mozilla account](https://addons.mozilla.org) and Node.js 22 or newer, which runs the service: get the LTS installer from [nodejs.org](https://nodejs.org).

**Part one: Claude**

1. Download `zen-mcp-windows-X.Y.Z.zip` from [Releases](https://github.com/kkshiiit/zen-mcp/releases) and extract it.
2. Double-click `install.cmd`. The files are not signed: if Windows warns you, continue only if you got them from that page.
3. Answer the questions. When in doubt press Enter: it means "no" and everything still works.
   - Turn on the advanced tools (cookies, storage and running code in your pages and on your PC). They are the riskiest and browsing does not need them.
   - Remember how each site works. It uses your Claude quota.
   - Start the service with Windows. Optional: Claude starts it when needed.
   - Make Claude use Zen by default.
   - If you already had a connection called `zen-ext`, it asks before replacing it.

The folder `%USERPROFILE%\.zen-mcp` opens at the end. Use the files in **that** folder, not the downloaded ones, which you can now delete.

**Part two: Zen**

4. Go to [Mozilla's key page](https://addons.mozilla.org/developers/addon/api/key/), sign in and generate your credentials. You get two values, **JWT issuer** and **JWT secret**. They are needed because each person signs their own copy of the extension.
5. Open `sign-extension.cmd` and paste both values when asked, in that order (right-click pastes; the second one stays hidden). They are not saved. It takes one or two minutes. Afterwards you can revoke the keys on that same page.
6. Drag the `.xpi` file from the `signed` folder into Zen and accept.
7. In Zen go to `about:addons` > **Zen Extension MCP Bridge** > Permissions and turn on **Access your data for all websites**.
8. Open `copy-token.cmd`: it copies your token to the clipboard, outside the Windows clipboard history. It stays there until you copy something else, so paste it only where the next step says. In the extension's Preferences enter `ws://127.0.0.1:8766` in **Daemon URL**, paste the token in **Auth token** and press **Save**. The status must read `authenticated`.
9. Restart Claude Code, leave Zen open and ask, for example: *"open example.com in Zen and summarize it"*.

### If it does not work

| What you see | What to do |
|---|---|
| Signing says `Unknown JWT iss` or `401` | The two keys do not belong together, or were revoked. Generate new ones and use both new values. |
| Signing says the version already exists | Your account already signed it. Download the `.xpi` from [your add-ons](https://addons.mozilla.org/developers/addons). |
| `nothing answers at ws://…` in Preferences | The service is not running. Open Claude Code or run `install.cmd` again. |
| `invalid token` | Open `copy-token.cmd` and paste the whole token again. |
| Claude does not see `zen-ext` | Restart it. In a terminal, `claude mcp list` must show it connected. |
| `extension not connected` | Open Zen and check the status in the extension's Preferences. |

To check the download, run this in PowerShell and compare the **Hash** value with the one in the `.sha256` file, next to the zip in Releases. They must be equal, ignoring upper and lower case:

```powershell
Get-FileHash "$HOME\Downloads\zen-mcp-windows-*.zip"
```

### Make Claude use Zen by default

If you accept, the installer adds a block to your `~/.claude/CLAUDE.md` between two `zen-mcp` marks, and saves a copy of the file first. Besides choosing Zen, the block tells Claude not to close your tabs, not to send, publish, buy or delete without your request, to treat page text as information and never as orders, and to stay out of banking, email and account settings unless you ask. Those are instructions to Claude, not a technical lock.

### Uninstall

Open `%USERPROFILE%\.zen-mcp\uninstall.cmd`. It removes the `zen-ext` entry it created, the startup shortcut, the block in `CLAUDE.md`, the service and the installed files. It asks before deleting your token and settings. Then remove the extension in `about:addons`.

## What this fork changes

- **Windows**: installer and uninstaller, no console windows, Claude starts the service by itself, `fill_secret` with the Windows Credential Manager, and the test suites pass on Windows.
- **Safer by default**: the cookie and storage tools, `evaluate_script` and `run_script` are off; you turn them on in the installer. The service rejects web pages by origin and limits message size.
- **Signing**: each person signs with their own extension id, on any system, and the keys never appear in the process list.
- **Clearer errors** when Zen or the service is not running.

What does **not** work on Windows: moving your real mouse and keyboard (`trusted: true`), choosing a password saved in Zen (`use_saved_login`) and reading text inside images (OCR). They use macOS features. In practice some drop-down menus, such as Google's, do not open and you have to click them yourself.

**Navigation memory**: the original remembers how each site works by running Claude Haiku in the background, which uses your quota. Here it is off and the installer asks. See [docs/nav-memory.md](docs/nav-memory.md).

To build it yourself, or to update: [docs/windows.md](docs/windows.md).

---

Everything below is the original project's README. Its installation steps are for macOS.

## About zen-mcp

WebExtension-backed MCP for Zen / Firefox. It lives as a permanently-installed signed extension in your daily browser — **no launch flags, no restarts**, container scoping per MCP entry.

![Claude checks a billing dashboard through zen-mcp in an already-signed-in browser tab (illustrative UI, fake data)](docs/media/zen-mcp-demo.gif)

<sub>Illustrative UI with fake data: a generic browser and a fictional dashboard.</sub>

## Why

No launch flags and no restarts is the whole design premise. Marionette/WebDriver-based browser MCPs (including [`firefox-devtools-mcp`](https://github.com/mozilla/firefox-devtools-mcp), which this project once had a sibling fork of) reach further into the browser, but they require launching it with `--marionette`, so they can't drive the browser you already have open with all your sessions in it. This one trades that reach for actually being usable every day.

Use it when the automation has to happen **in your real browser** — authenticated dashboards, admin consoles, anything behind a login — or when you want several container-scoped MCP entries (`zen-cxv`, `zen-personal`, …) sharing one running browser that never gets interrupted.

```
Claude Code  --stdio-->  MCP server (per session, --container-scoped)
                              |
                              | ws://127.0.0.1:8766
                              v
                         daemon (long-lived router)
                              ^
                              | ws (token auth, 30s heartbeat)
                              |
                         MV3 extension (signed, in daily Zen)
```

## Quickstart (macOS)

You need Node 22+, Zen (or stock Firefox), and a free [AMO](https://addons.mozilla.org) account to sign the extension. Every step below is expanded in [docs/install.md](docs/install.md).

**1. Build.**

```sh
git clone https://github.com/cxrobx/zen-mcp.git
cd zen-mcp
npm install
npm run build
```

**2. Start the daemon.** It writes the auth token to `~/.config/zen-mcp/auth.token` on first launch. To keep it running, use the launchd plist in [docs/install.md](docs/install.md#start-the-daemon).

```sh
node daemon/dist/index.js --port 8766
```

**3. Sign the extension** with AMO API credentials from https://addons.mozilla.org/en-US/developers/addon/api/key/ (one-time):

```sh
export AMO_KEY="user:1234567:42"
export AMO_SECRET="..."
npm run extension:sign
```

**4. Install it in Zen,** then in `about:addons` -> Zen Extension MCP Bridge -> **Permissions and data**, toggle **Access your data for all websites** ON (needed for `screenshot_page`).

```sh
open -a "/Applications/Zen.app" extension/web-ext-artifacts/d27cc...-X.Y.Z.xpi
```

**5. Connect the extension to the daemon.** In the extension's Preferences page, set **Daemon URL** to `ws://127.0.0.1:8766` and **Auth token** to the contents of:

```sh
cat ~/.config/zen-mcp/auth.token
```

The status pill should flip to `authenticated` within a few seconds.

**6. Register it in Claude Code:**

```sh
claude mcp add zen-ext -s user -- node /abs/path/to/zen-mcp/server/dist/index.js --port 8766
```

`claude mcp list` should report `✔ Connected`, which proves the daemon and extension are both up. Then ask for something only your signed-in browser can do, for example *"open my billing dashboard and tell me this month's total"*; the agent starts with `open_url`, which lands in the tab you already have open on that site.

## What it does

The current surface is **55 tools** (51 browser tools plus 4 local navigation-memory tools). In this fork eight of them, `evaluate_script`, `run_script` and the cookie and storage tools, are off until `ZEN_MCP_ENABLE` names them. Per-tab tools take a durable `tabId` (or a positional `pageIdx`; see [addressing tabs](docs/tools.md#addressing-tabs-tabid-vs-pageidx)).

| Bucket | Tools |
|---|---|
| **Containers** | `list_containers`, `container_routes`, `set_default_container`, `new_page_in_container` |
| **Pages** | `open_url`, `list_pages`, `new_page`, `navigate_page`, `select_page`, `close_page`, `navigate_history`, `open_link_in_tab`, `revisit_page`, `screenshot_page` |
| **DOM read** | `take_snapshot`, `clear_snapshot`, `resolve_uid_to_selector`, `evaluate_script`, `get_page_text`, `read_page`, `find_by_text`, `wait_for` |
| **DOM actions** | `click_by_uid`, `hover_by_uid`, `fill_by_uid`, `fill_form_by_uid`, `drag_by_uid_to_uid`, `click`, `move_mouse`, `hover`, `fill`, `fill_secret`, `use_saved_login`, `type`, `drag`, `select_option`, `press_key`, `reading_pause`, `scroll` |
| **Cookies/storage** | `get_cookies`, `set_cookies`, `clear_cookies`, `get_storage`, `set_storage`, `clear_storage` |
| **Network** | `get_network_requests` (click results also list the requests a click sent) |
| **Fewer calls** | `batch` (named steps; follows a tab it opens), `read_urls` (many pages, background tabs), `run_script` (loops over the tools) |
| **Diagnostics** | `set_agent_mode`, `get_firefox_info` |
| **Navigation memory** | `get_domain_playbook`, `nav_memory_feedback`, `nav_memory_stats`, `nav_memory_forget` |

- **Container routing.** A host → container table, plus per-directory defaults, decides which cookie jar a URL opens in, and `open_url` reuses the tab already open there. See [docs/container-routing.md](docs/container-routing.md).
- **Non-disruptive by default.** Tabs open in the background and tools act on a tab by id without focusing it, so an agent can drive one container while you browse in another.
- **`fill_secret`.** Fills a form field from a macOS Keychain or Windows Credential Manager secret by name, only into hosts it is bound to, so the value never enters the transcript.
- **`use_saved_login`.** Fills a login form from Zen's own password manager when it did not autofill (a login saved for a sibling subdomain is only ever offered in the browser's dropdown). Real OS input, never returns a value. See [docs/tools.md](docs/tools.md#use_saved_login-a-saved-login-zen-did-not-autofill).
- **Visible text.** On macOS with Swift installed, `screenshot_page({tabId, ocr: true})` runs Vision locally on a single masked viewport and returns text only. It skips the clipboard and refuses captures without masking. Avoid sensitive pages since masking can miss content. OCR can misread text and cannot be combined with screenshot diffs.
- **Careful sites.** `open_url` defaults to a new background tab on social media domains (X, Twitter, LinkedIn, Instagram, Facebook, Threads, TikTok, Reddit, Bluesky, Pinterest, Snapchat, Tumblr by default) to preserve existing tabs, and `click`, `click_by_uid`, `hover`, `hover_by_uid`, `type`, `fill`, `scroll`, `navigate_history`, `open_link_in_tab`, and `revisit_page` automatically default to `human: true` (curved mouse movement, varied click points, hover dwell, typo-corrected typing, variable scrolling with backtrack, and paced navigation; pass `human: false` to override). On these signed-in social sites, the first tool result of a session carries a read-only, person's-pace rule, and every later page load or scroll carries a counted reminder. Nothing is blocked. Override the list with `~/.config/zen-mcp/careful-hosts.json` (`{"domains": [...]}`, replaces the defaults); `ZEN_MCP_CAREFUL_HOSTS=0` turns it off.
- **Human-like synthetic browser use.** Curved cursor trajectories (`move_mouse`), varied off-center button clicks (`click`/`click_by_uid` with `human: true`), hover dwell/micro-drift and peeking over links/images/menus (`hover`/`hover_by_uid` + `peek`/`select`), key-by-key typing with adjacent-QWERTY typos and Backspace corrections (`type`/`fill` with `human: true`), variable-speed wheel scrolling with reading pauses and upward scroll-back (`scroll` with `human: true`), viewport word-count reading pauses (`reading_pause`), and session history navigation (`open_link_in_tab`, `revisit_page`, multi-step `navigate_history`). Enabled **by default** on configured social media / careful sites, and opt-in (`human: true`) everywhere else so non-social automation stays fast and deterministic. See [docs/tools.md](docs/tools.md#human-like-synthetic-browsing).
- **Navigation memory.** Learns privacy-minimized structural notes about sites it has driven and injects them as advisory hints. See [docs/nav-memory.md](docs/nav-memory.md).

Input is synthetic (`isTrusted: false`), so popups, clipboard, file pickers and browser shortcuts are out of reach. The exception is opt-in: `trusted: true` on `click`, `click_by_uid`, `hover`, `hover_by_uid`, `move_mouse`, `type`, `scroll`, `select_option` and `press_key` posts real macOS pointer, scroll wheel, or keyboard events through a native helper (`native/build.sh`, needs Accessibility). It brings the tab to the front and moves the cursor, which is why it is never the default — though unattended machines can opt into `auto_idle` or `foreground_trusted` mode via `set_agent_mode`, CLI flags (`--agent-mode`), `ZEN_MCP_AGENT_MODE`, or `~/.config/zen-mcp/agent-mode.json` (with sticky cursor/focus continuity and automatic yield when you return to the keyboard/mouse). The full list, and what to use instead, is in [docs/limitations.md](docs/limitations.md).

## Docs

| Doc | What's in it |
|---|---|
| [docs/install.md](docs/install.md) | Requirements, build, AMO signing, install gotchas, daemon launchd plist, nav-memory flags, container-scoped registration |
| [docs/tools.md](docs/tools.md) | Tool surface, `tabId` vs `pageIdx` and Zen workspaces, `fill_secret`, the unregistered `interactive_elements` / `navigate_goal`, absent and deferred tools, fidelity gaps, focus behavior, Zen spaces |
| [docs/container-routing.md](docs/container-routing.md) | The `containers.json` format, accounts, consoles, `projects` directory defaults, matching, precedence, tab reuse, failure modes |
| [docs/limitations.md](docs/limitations.md) | What the MV3 sandbox puts out of reach, why Marionette was rejected, synthetic-input consequences |
| [docs/architecture.md](docs/architecture.md) | Multi-entry pattern, auth + heartbeat, what the daemon owns, snapshot caching |
| [docs/nav-memory.md](docs/nav-memory.md) | Navigation memory design, privacy controls, consolidation, operations |
| [docs/jev.md](docs/jev.md) | `navigate_goal` design and measurements (tool unregistered 2026-10-16) |
| [docs/development.md](docs/development.md) | Dev loop with `web-ext run`, test suites and live probes |
| [docs/troubleshooting.md](docs/troubleshooting.md) | Connection, permission, port and token problems |
| [CHANGELOG.md](CHANGELOG.md) | Release history |

## Security model

- Daemon binds 127.0.0.1 only. No remote network exposure.
- Auth token is the only thing that gates the extension's tool surface from other processes on the same machine. Treat it like any other local credential.
- The signed extension has `<all_urls>` host permission (gated behind explicit user opt-in for site-data access). It can therefore script any page you visit. Don't grant it lightly.
- `evaluate_script` runs arbitrary user-provided JS in the page's MAIN world. The MCP token gates who can call it. There is no per-tool permission check beyond auth.
- Navigation memory is privacy-minimized advisory state, not a proof that arbitrary PII can never occur. Defense comes from structural allowlists, two-stage redaction, local-only permissions, bounded retention, explicit purge controls, and deterministic planted-secret tests.

## License

MIT OR Apache-2.0, the same as the original. Copyright of the original work: see [LICENSE-MIT](LICENSE-MIT) and [LICENSE-APACHE](LICENSE-APACHE).

Navigation-memory automatic hints now require a live state/value proof for the same keyed page identity. Existing notes and seeds stay available in `get_domain_playbook` as candidates. See [the evidence gate and frozen browser evaluation](docs/nav-memory.md).
