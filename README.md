# Atom

A fast, built-in entertainment app for older Teslas, made for the browser in a 2019 Model 3 with the Intel Atom (MCU2) computer. A swipeable video feed, live football, Reddit, X and news that open inside the app, for use while parked. It adds what the car's own screen does not offer.

![Atom's home screen: a large thin clock above a glowing horizon, with a dock of five apps](docs/home.png)

Heavy social media sites struggle on that hardware. Atom keeps its own part as small as possible: the home screen and almost every built-in screen arrive in a single response of about 20 KB gzipped, plus 2 to 9 KB the first time TikTok, Reddit or Sports is opened, with no framework and no runtime dependencies.

## What it does

- **TikTok:** Atom For You, a shuffled feed of public videos chosen by Atom from your creators and interests, played in TikTok's official player. Likes and saves steer it and stay in the browser. Swipe up for the next, down to go back, tap to pause. The next video waits ready behind the current one, and nothing repeats until everything has been shown. It is never presented as TikTok's own For You, which opens on TikTok because there is no supported way to show it elsewhere.
- **Sports:** live scores, fixtures, results, tables, top scorers, line-ups on a pitch, match events, statistics and head to head, in Australian time. Follow clubs, hide scores until you ask, and read Reddit posts about a match. Football first, with basketball, cricket and tennis. [Powered by SportScore](https://sportscore.com/).
- **X:** recent public posts from accounts you choose, newest first, in tabs by topic. Text, photos, quoted posts, links and bookmarks open inside Atom, and videos play in X's own player. You can hide scores and words that may be spoilers. It is not X's For You, and it never asks for an X login.
- **News:** opens on breaking news, Melbourne, Sydney and technology, with sections for soccer, PSG, Apple, movies and Tesla. Includes bookmarks, read tracking and search over cached headlines.
- **Reddit:** one feed mixed from the communities you choose, with post text, photos and comments. Today's most upvoted posts first, through RedListen, with NewsBlur, Open RSS and then saved posts as fallbacks. No Reddit account needed.
- **Diagnostics:** measures the car's browser, network, touch response and video playback using bundled test clips.
- **Settings:** Balanced, Performance and Data Saver modes. Preferences stay in the browser.

![Sports: the next and last Paris Saint-Germain match above the day's results](docs/sports.png)

## Why Sports replaced Instagram

Instagram was one of the first five apps. The aim was your own feed, inside Atom. That turned out not to be possible by legitimate means:

- Meta's supported APIs serve professional accounts and have no home feed. The one for personal accounts ended in December 2024.
- Instagram's site refuses to be shown inside another site.
- What was left was a grid of hand-picked public accounts, where tapping a post opened Instagram. That made it the one screen that was mostly a link, in an app meant to have everything built in.

Private APIs, saved logins and scraping could have gone further. They were ruled out, because they put the account at risk.

Sports suits the car better. SportScore's free API needs no key and allows personal projects, so Atom can draw every screen itself: plain text, no video, and no heavy site to load. Following live football is also something the car does not offer. The home screen kept its design, and only the second icon and its label changed.

## Progress so far

1. **Launcher:** a clock and five tiles that opened each service's site.
2. **Built in:** TikTok, X and News open on content inside Atom.
3. **Swipe feed:** TikTok became one shuffled feed with the next video ready and waiting.
4. **Reddit:** posts and comments inside Atom, first through Open RSS, then NewsBlur, and now RedListen, which ranks the day's posts by votes. Saved posts are the safety net.
5. **Simpler screens:** rows of buttons gave way to one line of words.
6. **Sports:** replaced Instagram, as explained above.
7. **Atom For You:** interests, likes and saves shape the TikTok feed.
8. **X:** chosen accounts read inside Atom, after X's own timeline embeds stopped working.

Next: testing in the car. See the [roadmap](ROADMAP.md).

## How it works

Plain JavaScript modules are bundled by esbuild and inlined into one HTML page, served by a Cloudflare Worker. The Worker also fetches and trims the news, Reddit, X and sports data. A strict Content Security Policy pins the exact script by hash, and embeds run in frames on their provider's origin, so they cannot read Atom's storage. At most two players exist at a time, the one playing and the next one waiting, and both are removed when you leave the screen.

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

Then open http://127.0.0.1:4173. Sports needs no code. To use News, Reddit and X locally, start it with a temporary `NEWS_KEY` environment variable and enter the same value in the reader.

`npm test` covers the Worker and link handling. `npm run resilience` drives Chrome through swiping, live scores, stalled feeds, lost connections, damaged storage and refused sound, with every outside service stubbed. The other scripts run against the local server by default. Some, such as `integration.mjs` and `x-test.mjs`, contact the real services. TikTok limits local addresses, so it often reports that it is busy there.

A few optional helpers run once on your own computer. `redlisten.mjs` checks a free RedListen key for Reddit and stores it on your Worker. `newsblur.mjs` connects a free NewsBlur account as its fallback. `tiktok.mjs` adds the likes and favourites from TikTok's official data export. `weir.mjs` checks a free Weir key for X and stores it on your Worker. `xfeeds.mjs` checks an Open RSS token.

To host your own copy, `deploy.mjs` publishes to Cloudflare Workers using `CF_ACCOUNT_ID`, `CF_API_TOKEN` and `NEWS_KEY` from the environment. It replaces any Worker named `atom-preview`, or `project-atom` when `ATOM_PRODUCTION=yes` is set.

## Good to know

Parked use only. Atom cannot tell whether the car is in Park. It does not modify the car's software or work around its restrictions.

This is an independent project, not affiliated with Tesla or any of the services it links to. Their names and logos belong to their owners.

## Credits

Atom relies on other people's work. Thank you to all of them.

**Content and players**

- Scores, tables, line-ups and statistics are [Powered by SportScore](https://sportscore.com/), through its free API.
- Reddit posts and comments arrive through [RedListen](https://redlisten.com/), within its free plan. It is independent and not affiliated with Reddit. [NewsBlur](https://newsblur.com/), an open source reader, is the fallback, then [Open RSS](https://openrss.org/), a nonprofit that runs on [donations](https://openrss.org/donate). The posts belong to the Reddit users who wrote them, and each one names its author and links to the original.
- X posts arrive through [Weir](https://weirapp.io/), an independent service, within its free monthly credits, with [Open RSS](https://openrss.org/) as the fallback. Weir is [not affiliated with or licensed by X](https://weirapp.io/about). The posts belong to the people who wrote them, and each one links to the original.
- Headlines come from the public feeds of The Guardian, BBC News and BBC Sport, ABC News, The Age, The Sydney Morning Herald, Ars Technica, TechCrunch, 9to5Mac, WIRED, PSG Talk, MacRumors, SlashFilm, Variety, The Driven and Teslarati. Every story links to its publisher.
- TikTok and X posts play in those services' own players. The videos belong to their creators.

**Tools**

- [esbuild](https://github.com/evanw/esbuild) (MIT) bundles the code, [Playwright](https://github.com/microsoft/playwright) (Apache 2.0) drives the browser tests, and [Prettier](https://github.com/prettier/prettier) (MIT) formats it.
- [FFmpeg](https://ffmpeg.org/) and [x264](https://www.videolan.org/developers/x264.html) made the test clips.
- [Cloudflare Workers](https://workers.cloudflare.com/) hosts it.

**Studied, no code used**

These helped in working out what was possible:

- [RSSHub](https://github.com/DIYgod/RSSHub), an open source feed generator, looked at for X.
- [Redlib](https://github.com/redlib-org/redlib), [Eddrit](https://github.com/corenting/eddrit) and [ProxiTok](https://github.com/pablouser1/ProxiTok), alternative front ends.
- [TikTok-Api](https://github.com/davidteather/TikTok-Api), an unofficial Python library.
- [Manifold](https://www.manifoldmcp.com/), a paid data service tried for Reddit.
- [Arctic Shift](https://github.com/ArthurHeitmann/arctic_shift), a Reddit archive for researchers and moderators.
- [Hushread](https://hushread.com/), a feed reader with useful write-ups on what still works.
- [Reddit's developer platform documentation](https://github.com/reddit/devvit-docs).

Built with help from [Claude](https://claude.com/claude-code), Anthropic's AI model.
