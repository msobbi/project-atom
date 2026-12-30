# Atom

A lightweight entertainment launcher for older Teslas, made for the browser in a 2019 Model 3 with the Intel Atom (MCU2) computer. TikTok, Instagram, X, Reddit and News in one place, for use while parked.

![The Atom launcher: a large thin clock above a glowing horizon, with a dock of five apps](docs/launcher.png)

Heavy social media sites struggle on that hardware. Atom keeps its own part as small as possible: the launcher and every built-in screen arrive in a single response of about 13.5 KB gzipped, with no framework and no runtime dependencies.

## What it does

- **TikTok:** queue public videos and play them one at a time in TikTok's official player. For You opens on TikTok itself, because TikTok has no supported way to show it elsewhere.
- **Instagram and X:** save public posts and view them in each service's own embed, with an Open link as a fallback.
- **Reddit:** pin communities and threads, and search within a community. Reading happens on Reddit.
- **News:** a built-in reader for 13 RSS feeds with bookmarks, read tracking, filters and search over cached headlines.
- **Diagnostics:** measures the car's browser, network, touch response and video playback using bundled test clips.
- **Settings:** Balanced, Performance and Data Saver modes. Preferences stay in the browser.

## How it works

Plain JavaScript modules are bundled by esbuild and inlined into one HTML page, served by a Cloudflare Worker. The Worker also fetches and trims the RSS feeds. A strict Content Security Policy pins the exact script by hash, and embeds run in sandboxed frames on their provider's origin, so they cannot read Atom's storage. Only one player exists at a time, and it is removed when you leave the screen.

More detail: [architecture](ARCHITECTURE.md), [security](SECURITY.md), [integrations and their limits](INTEGRATIONS.md), [performance](PERFORMANCE.md), [testing in the car](COMPATIBILITY.md), [roadmap](ROADMAP.md) and [changes](CHANGELOG.md).

## Performance

Measured in desktop Chrome with a 16× CPU slowdown, 384 kbps and 600 ms latency. **These are not results from the car**, which has not been benchmarked yet.

| | RC2 | Now |
|---|---:|---:|
| Refresh all 13 news feeds | 4.46 s | about 1.45 s |
| Data to reopen the launcher | 13,206 B | 300 B |
| Dropped frames, 480p30 and 720p30 test clips | 0 of 180 | 0 of 180 |

## Run it locally

Needs Node 22 or newer. The browser tests also need Google Chrome.

```bash
npm ci --ignore-scripts
npm test
npm run resilience
node local.mjs
```

Then open http://127.0.0.1:4173. To use News locally, start it with a temporary `NEWS_KEY` environment variable and enter the same value in the reader.

`npm test` covers the Worker and link handling. `npm run resilience` drives Chrome through stalled feeds, lost connections, damaged storage and rapid tapping, with every outside service stubbed. The other scripts run against the local server by default. Some, such as `integration.mjs` and `x-test.mjs`, contact the real services.

To host your own copy, `deploy.mjs` publishes to Cloudflare Workers using `CF_ACCOUNT_ID`, `CF_API_TOKEN` and `NEWS_KEY` from the environment. It replaces any Worker named `atom-preview`, or `project-atom` when `ATOM_PRODUCTION=yes` is set.

## Good to know

Parked use only. Atom cannot tell whether the car is in Park. It does not modify the car's software or work around its restrictions.

This is an independent project, not affiliated with Tesla or any of the services it links to. Their names and logos belong to their owners.

Built with help from [Claude](https://claude.com/claude-code), Anthropic's AI model.
