# t3+

t3+ is a Chrome extension for the [T3 Code](https://t3.codes) web app. It adds a pixel-art
glow behind a glass composer, usage widgets on the new-thread page, bot threads that look
like chat contacts, profile tabs for the sidebar, and a screenshot mode that swaps your
thread and project names for made-up ones.

It only styles the page T3 already renders. There's no fork of T3, and the extension never
writes anything to T3.

![t3+ on T3 Code's new-thread page: the dithered glow, glass composer and usage widgets](docs/images/home.png)

<sub>Screenshot mode is on in these images, so every name is a stand-in.</sub>

t3+ is an unofficial, personal project, not made by or affiliated with the T3 Code team.
T3 changes often, so an update can break part of it until it's fixed here.

> **This is a fork** of [alextyhwang/t3plus](https://github.com/alextyhwang/t3plus).
> Its `desktop` branch also runs t3+ inside the T3 Code **desktop app**, not only as a
> Chrome extension, and adds a Gemini pool and a longer Activity heatmap.
> See [This fork](#this-fork) below. Everything else works as upstream describes.

## What it adds

- A dithered glow sits behind a see-through composer. Pick Bayer, Grain or Spectrum
  pixels, a smooth gradient, one of the bundled Aurora, Contours and Facets wallpapers,
  or your own image. It follows your T3 theme color and shrinks smoothly to the bottom
  of the pane when you open a thread.
- Usage widgets under the new-thread composer show your Codex and Claude weekly pools
  with a projection to the next reset, a tokens-per-day heatmap, and T3's usage and spend
  chart, all drawn in the same pixel style. The current provider's pool also appears in
  T3's thread details panel.
- Add `[[t3plus:bot:v1]]` to a thread's title and it shows up like a chat contact:
  a pixel face that reacts to the thread's status, a clean name, and what it's doing
  (approvals and questions first, then running work) or its next scheduled update.
- Profile tabs (All, Work, Personal and so on) above the thread list hide the rows
  outside the selected profile.
- An optional Assistant group puts your bots on top of the thread list, with one router
  bot's threads folded under it. See [docs/assistant-group.md](docs/assistant-group.md).
- A floating browser preview sits below thread details and can expand into the upper
  chat column. See [docs/floating-preview.md](docs/floating-preview.md).
- In screenshot mode (Alt+Shift+D), thread titles, projects, branches, machines,
  profiles, bots and message text turn into believable stand-ins, while widgets, icons and
  times stay real. Press the shortcut again and everything comes back. Only the visible text
  changes, so T3's data is never touched.
- There's also an optional title-first layout for thread rows, a compact sidebar
  header, and a t3+ page in T3's Settings with a live preview (the toolbar icon opens it).

![A thread in screenshot mode, with the Claude pool in the thread details panel](docs/images/thread.png)

## Install

1. Download `t3plus-vX.Y.Z.zip` from the
   [latest release](https://github.com/alextyhwang/t3plus/releases/latest) and unzip it.
2. Open `chrome://extensions` (or the same page in another Chromium browser) and turn on
   Developer mode.
3. Click Load unpacked and pick the unzipped folder.
4. Reload https://app.t3.codes and click the t3+ toolbar icon to open its settings.

The glow, composer, wallpapers, screenshot mode and bot faces work right away. The usage
widgets, bot status and profile tabs read small JSON files that you publish from the
machine running T3, and they need a build that knows where those files are.
[docs/setup.md](docs/setup.md) explains both.

To update, unzip the new release over the old folder, click reload on the t3+ card in
`chrome://extensions`, and reload the T3 tab. Your settings carry over.

### Building from source

You need Node 20 or newer.

```sh
git clone https://github.com/toolcallsdev/t3plus.git
cd t3plus
npm install
npm run build        # writes dist/; load that folder instead
```

Your feed folder and the optional integrations are set in `src/personal.js`
([docs/setup.md](docs/setup.md)).

## Privacy

The content script runs only on `https://app.t3.codes/*`. Its only permissions are
`storage` and the origins you add for your own feeds, which the background worker
fetches at exact URLs without cookies or redirects. It doesn't call T3's API, read
cookies or send anything to T3. Settings stay in your browser, with a copy in Chrome
Sync and in T3's page storage so a reinstall keeps them.

## Development

| Command | What it does |
| --- | --- |
| `npm run build` | build the extension into `dist/` |
| `npm run dev` | rebuild on change |
| `npm test` | unit tests (node:test + jsdom) |
| `npm run verify` | build + test; run before committing |
| `npm run harness` | serve the T3-shaped harness at `http://127.0.0.1:4378/env1/a1` |
| `CHROME=/path/to/chrome npm run screenshots` | render harness scenarios to `harness/out/` |
| `CHROME=/path/to/chrome npm run perf -- --runs 3` | measure t3+'s CPU, storage, Sync and DOM work over a scripted session ([numbers](docs/notes/PERFORMANCE.md)) |
| `npm run release:package` | build `release/t3plus-vX.Y.Z.zip` |
| `npm run release:check` | load that ZIP in Chromium against the harness fixture (needs Python 3.12 and Playwright) |
| `node harness/moods.mjs` | write `harness/out/moods.html` with every bot mood frame |
| `python tools/make_icon.py` | redraw the extension icons (needs Pillow) |

Every T3 selector t3+ depends on is in `src/config.js`. When T3 changes its markup, start
there. Changes are in [CHANGELOG.md](CHANGELOG.md) and plans in [ROADMAP.md](ROADMAP.md).

## This fork

These changes are on the `desktop` branch, which is the default branch here.

- **Runs in the T3 desktop app.** t3+ reads and pushes T3's route through `src/route.js`,
  so it works with the desktop app's hash routes (`#/env/thread`) as well as the hosted
  app's paths. The content script also dispatches a `t3plus:app` event with a `stop()`, so
  a host page can switch t3+ off without the extension.
- **Loopback feed server.** In the desktop app the page fetches the feeds itself, so
  `desktop/feed_server.py` serves exactly the three feed files on `127.0.0.1:4379`,
  read-only. It answers only to loopback `Host` headers (so DNS rebinding can't reach it)
  and sends CORS headers for the desktop window and the local Vite dev server. The
  extension build gets `http://127.0.0.1:4379/*` as its one host permission.
- **Gemini pool.** The home publisher reads Antigravity's Gemini Models weekly window and
  draws it like the Claude pool, in Gemini blue. A pool card appears only when that
  provider has data.
- **Activity heatmap covers all 26 weeks.** The publisher asks T3 for usage over the
  heatmap's whole range, not only the last 62 days, so older days show up too.

### Running it with the desktop app

The desktop app can't run Chrome extensions, but it can load a custom frontend
(**View → Use Custom Frontend…**). The t3+ frontend is T3 Code's own web app with t3+
built in. It also adds a GitHub-style activity card to the sidebar (T3 threads,
GitHub contributions, AI tokens) and a titlebar toggle for t3+.

**Quick way:** download `t3plus-frontend-t3code-<version>.zip` from
[Releases](https://github.com/toolcallsdev/t3plus/releases) for the T3 Code version in
**About T3 Code**, unzip it, then choose **View → Use Custom Frontend…** and pick the
`t3plus-frontend` folder. **View → Restore Bundled Frontend** switches back.

**Build it for your version:** `desktop/build-frontend.sh` reads the version of the T3 Code
app you have installed. It gets T3 Code's source at that release, applies
`desktop/t3code-frontend.patch`, copies t3+ in and builds. It prints the folder to pick.
Pass `latest` to build against the newest T3 Code release instead. You need git, Node and
[Vite+](https://github.com/pingdotgg/t3code/blob/main/docs/operations/00_development.md)
(`vp`). A custom frontend should match the installed app, so rebuild when T3 Code updates.

| File | What it does |
| --- | --- |
| `desktop/feed_server.py` | serves the feeds on `127.0.0.1:4379` (`T3PLUS_FEED_DIR`, `T3PLUS_FEED_PORT`) |
| `desktop/run_publishers.sh` | runs the feed publishers once; schedule it every couple of minutes (launchd, cron) |
| `desktop/build-frontend.sh` | builds the custom frontend for your installed T3 Code (`T3CODE_DIR`, default `~/.t3plus/t3code`) |
| `desktop/t3code-frontend.patch` | the changes to T3 Code's web app: t3+ loader hook, titlebar toggle, sidebar activity card |
| `desktop/loader.js` | loads t3+ in the desktop app and stands in for the extension's `chrome.*` APIs |
| `desktop/sync-to-t3code.sh` | builds t3+ and copies it into a T3 Code checkout (`T3CODE_DIR`, default `../t3code`) |

`run_publishers.sh` needs [uv](https://docs.astral.sh/uv/) and T3's `t3` CLI. It reads
`~/.t3` and `~/.local/bin/t3` and uses this Mac's time zone unless `T3_HOME`, `T3_CLI` or
`T3PLUS_TIME_ZONE` say otherwise. It writes the feeds to `desktop/feeds/`, which
`feed_server.py` serves by default.


[PolyForm Noncommercial 1.0.0](LICENSE). You can use, fork and change t3+ for any
noncommercial purpose. If you share it or a fork, keep the `Required Notice` line from
`LICENSE` so the original is credited. Commercial use, including use by a company for its
business, isn't allowed.
