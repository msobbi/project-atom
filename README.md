# Atom

A fast, built-in entertainment app for older Teslas, made for the browser in a 2019 Model 3 with the Intel Atom (MCU2) computer. A swipeable video feed, Instagram, X and live news that open inside the app, for use while parked.

![Atom's home screen: a large thin clock above a glowing horizon, with a dock of five apps](docs/home.png)

Heavy social media sites struggle on that hardware. Atom keeps its own part as small as possible: the home screen and every built-in screen arrive in a single response of about 19 KB gzipped, with no framework and no runtime dependencies.

## What it does

- **TikTok:** a shuffled feed of public videos from creators you choose, played in TikTok's official player. Swipe up for the next, down to go back, tap to pause. The next video waits ready behind the current one, and nothing repeats until everything has been shown. Your personal For You feed still opens on TikTok, which offers no supported way to show it elsewhere.
- **Instagram:** opens on creators' latest posts, and saved Reels play in place.
- **X:** opens on the posts you save, in X's own embed.
- **News:** opens on breaking news, Melbourne, Sydney and technology, with sections for soccer, PSG, Apple, movies and Tesla. Includes bookmarks, read tracking and search over cached headlines.
- **Reddit:** pin communities and threads, and search within a community. Reading happens on Reddit, which has no supported way to show a community elsewhere.
- **Diagnostics:** measures the car's browser, network, touch response and video playback using bundled test clips.
- **Settings:** Balanced, Performance and Data Saver modes. Preferences stay in the browser.

## How it works

Plain JavaScript modules are bundled by esbuild and inlined into one HTML page, served by a Cloudflare Worker. The Worker also fetches and trims the RSS feeds. A strict Content Security Policy pins the exact script by hash, and embeds run in frames on their provider's origin, so they cannot read Atom's storage. At most two players exist at a time, the one playing and the next one waiting, and both are removed when you leave the screen.

More detail: [architecture](ARCHITECTURE.md), [security](SECURITY.md), [integrations and their limits](INTEGRATIONS.md), [performance](PERFORMANCE.md), [testing in the car](COMPATIBILITY.md), [roadmap](ROADMAP.md) and [changes](CHANGELOG.md).

## Performance

Measured in desktop Chrome. **These are not results from the car**, which has not been benchmarked yet.

| | Result | Conditions |
|---|---:|---|
| Swipe to the next TikTok video | 0.06 to 0.1 s | 6× CPU slowdown, next video already waiting |
| Data to reopen Atom | about 300 B | unchanged version |
| Dropped frames, 480p30 and 720p30 test clips | 0 of 180 | 16× CPU slowdown |

## Run it locally

Needs Node 22 or newer. The browser tests also need Google Chrome.

```bash
npm ci --ignore-scripts
npm test
npm run resilience
node local.mjs
```

Then open http://127.0.0.1:4173. To use News locally, start it with a temporary `NEWS_KEY` environment variable and enter the same value in the reader.

`npm test` covers the Worker and link handling. `npm run resilience` drives Chrome through swiping, stalled feeds, lost connections, damaged storage and refused sound, with every outside service stubbed. The other scripts run against the local server by default. Some, such as `integration.mjs` and `x-test.mjs`, contact the real services. TikTok limits local addresses, so it often reports that it is busy there.

To host your own copy, `deploy.mjs` publishes to Cloudflare Workers using `CF_ACCOUNT_ID`, `CF_API_TOKEN` and `NEWS_KEY` from the environment. It replaces any Worker named `atom-preview`, or `project-atom` when `ATOM_PRODUCTION=yes` is set.

## Good to know

Parked use only. Atom cannot tell whether the car is in Park. It does not modify the car's software or work around its restrictions.

This is an independent project, not affiliated with Tesla or any of the services it links to. Their names and logos belong to their owners.

Built with help from [Claude](https://claude.com/claude-code), Anthropic's AI model.
