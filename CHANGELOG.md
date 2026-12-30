# 1.0.0-rc.1 · 30 December 2026

First parked field release on Cloudflare Workers. Five-tile launcher, persistent modes, public TikTok queue, X embed attempt, Instagram creator and Reddit community shortcuts, private RSS reader, 12 diagnostic clips and copyable compatibility report.

Known limits include external account handoffs, browser-local storage, possible publisher or widget failures, short synthetic clips, no vehicle Park signal, no verified MCU2 results and no supported native For You API. See ROADMAP.md for the outstanding release checks.

# 1.0.0-rc.2 · 30 December 2026

Monochrome clock and compact dock. Expanded saved libraries and landscape single-post viewer, explicit public TikTok example, Instagram post and Reel links, X account shortcuts, Reddit community search and thread bookmarks. One compressed HTML response for the interface. Added connection loss behaviour and bounded news pagination. See PERFORMANCE.md for constrained tests and limitations.

# Unreleased · after RC2 (local only, not deployed)

One visible change, requested by the owner on 31 December 2026: the home clock is 12-hour with a small am/pm in the date's size and colour. index.html and mark.svg are untouched.

- Clock: turns over on the minute and corrects itself as soon as the screen wakes. RC2 updated 60 seconds after load, so it could run up to a minute late.
- X: public posts now show their real content. The viewer frames X's own embed document on X's origin, sandboxed. Open on X remains.
- News: up to four feeds per request, a 25 second limit on stalled requests, and feeds that already arrived are kept when leaving the screen.
- Players: flicking through a queue loads only the post you stop on. Offline notices are no longer overwritten.
- Links: accepts Instagram /user/reel/ and /reels/ links, X photo and mobile links, TikTok photo posts, Reddit comment permalinks and u/ profiles, and links typed without https.
- Launcher: an unchanged page revalidates with an ETag instead of downloading again.
- Diagnostics: network checks stop after 60 seconds on a dead connection.
- Tests: resilience.mjs (stubbed faults, no provider contact) and x-test.mjs (live).
