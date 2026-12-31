# Architecture

HTML, CSS, SVG and plain JavaScript provide the launch path. The app has five tiles, small lists and a single active route. Preact could help larger shared component trees, but here event delegation and simple functions avoid shipping a runtime. No polyfill service, remote font, analytics, background feed refresh or application server at home.

Hash navigation imports one feature module on demand. A generation counter rejects stale imports. Navigation and pagehide dispose listeners, cancel fetches and remove players. The browser can retain module code. The clock wakes once per minute and skips painting while hidden. Native content is text-first in all modes. No social image proxy or speculative media. Balanced enables short press transitions and 20 news rows per page. Performance uses 10, Data Saver 8 and a maximum of five results per feed. Both remove transitions. Show more is bounded by the feed and bookmark caps.

The Worker packages text resources with pack.mjs and serves MP4s through static assets. News uses up to two simultaneous same-origin requests with fixed publisher paths, one same-origin RSS redirect, short upstream caching and 15-minute client freshness. A narrow RSS extractor handles only the publisher formats tested. No XML entity resolution, HTML injection or full articles. Existing stories survive network failure. An unavailable store falls back to tab memory where possible. Delete Atom data clears Atom keys. A refresh can repopulate news. Browser-managed HTTP cache remains subject to browser controls.

## RC2 delivery change

The static screen modules remain separate in source. esbuild bundles them at release time. One HTTPS response contains all five views, settings, diagnostics and the dock. A CSP hash pins the exact inline script, including trailing whitespace. Only the active screen mounts. MP4s, provider frames and private feed requests stay out of the startup response. This trades a few kilobytes of compressed text for no route import waterfall, no failed-import cache on lost connections and no third-party call before a user action. Existing screen navigation and local libraries work when disconnected with the tab open. A cold start still needs a connection.

The news renderer caps mounted rows at 20, 10 or 8 according to mode. Pagination replaces the list. Simple read and bookmark toggles update individual DOM elements. Search waits 100 ms after typing. Refresh skips offline requests and aborts on route exit. A full feed run can contact 13 sources but there are at most two simultaneous requests. The current page can still show partial data while a refresh completes.

## After RC2

/feeds accepts one to four distinct feed numbers and returns each result or null, so one failing publisher does not affect the others. The browser still makes at most two requests at once. A complete refresh uses 4 Worker requests instead of 13. /feed remains for tabs already open on an older build. pack.mjs hashes the finished Worker, page and headers together, into the page ETag, so any change invalidates the stored copy.

TikTok runs in public/feed.js as a shuffled feed. It keeps one player on screen and, in Balanced mode, a second one started muted and paused behind it, so a swipe only has to resume it. Performance and Data Saver keep a single player. A player is always given its address before it joins the page, because WebKit otherwise drops the referrer that TikTok requires. News fetches only the feeds behind the current section.

## Reddit reader

public/reddit.js is built as its own file of about 3.3 KB gzipped and imported the first time Reddit is opened, so the first page stays under its 20 KB limit. Shared helpers are passed to it. If it cannot load, the saved library opens instead. The reader asks for one community at a time, at least 1.5 seconds apart, stores up to 15 lists of 20 posts, and never asks again before the stated expiry. One photo is in the page at a time.

## Sports and Atom For You

public/sports.js and public/foryou.js follow the same pattern as the Reddit reader: separate files, fetched on first use. Sports asks the Worker, which asks SportScore for each competition on both UTC dates an Australian day covers, three requests at a time, and returns only the fields the screen draws. It polls once a minute, only while a match is on and the screen is visible, and never in Data Saver. To add a sport, add its competitions to the list at the top of public/sports.js. public/foryou.js holds the videos and the weighting: an interest is picked first, then an account, and likes add a capped amount.

## Reading screens

News and Reddit share public/list.js for their rows, story view and menu, and public/list.css for their look. The styles are packed into the first response after atom.css, so opening a screen adds no style sheet.
