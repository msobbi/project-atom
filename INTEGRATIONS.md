# Feasibility and access review

|Service|Native in this build|Platform only or blocked|Approval, cost and trust boundary|
|---|---|---|---|
|TikTok|Local queue of explicit video IDs, single official player, previous/next|Actual For You, Following, search, profiles, likes, comments, favourites and account state belong on TikTok|No keys for [Player](https://developers.tiktok.com/docs/en/embed-player). [Login Kit](https://developers.tiktok.com/products/login-kit) grants scoped consent. [Display](https://developers.tiktok.com/docs/en/display-api-overview) lists a consenting creator’s public uploads. Neither grants a live recommendation feed.|
|Instagram|Local creator and public post library, on-demand Instagram embed attempt|Personal feed, stories, Reels, saved items and interactions on Instagram|[Meta API](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api) targets professional accounts. Reviewed permissions for third parties. Public embeds depend on author settings and oEmbed access, no private feed.|
|X|Official search, local account library and public post widget attempt|Home tabs, trends, replies, bookmarks and media on X|[Pay per use](https://docs.x.com/x-api/getting-started/pricing), standard post reads listed at US$0.005 each. Developer project and user OAuth for reverse chronological timeline, distinct from algorithmic For You. Check [endpoint limits](https://docs.x.com/fundamentals/rate-limits) and remaining/reset headers before any integration.|
|Reddit|Local community and thread bookmarks, community-scoped search, New, Top and classic website links|Home, subscriptions, popular, threads, votes, saved, profiles and media on Reddit|Obtain [explicit client approval](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data), app ID and registered redirect, OAuth and identifying user agent. [Eligible free access](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki) generally 100 queries/minute per OAuth client averaged over ten minutes. Terms and fees depend on approval.|
|News|Chronological RSS reader, local selection, read history and bookmarks|Article body and subscriptions on publisher sites|Private noncommercial reading only. [Guardian RSS](https://www.theguardian.com/help/feeds). No paid API.|

## TikTok investigation

[For You](https://support.tiktok.com/en/getting-started/for-you/test-for-you) relies on TikTok's own session and recommendation system. Research tools concern qualifying research on public data. Data exports are historical, posting APIs write media, and creator embeds and native playlists have a chosen source. None documents a personalised stream. No supported lightweight web endpoint found. Mobile layout is site-selected and a Lite app cannot run as an MCU web document. [ProxiTok](https://github.com/pablouser1/ProxiTok) is an AGPL-3.0 alternative PHP frontend, provides no supported grant to this private feed and would add hosting and upstream dependencies. No code reused.

A top-level handoff retains the best chance of first-party login, gestures, sound and personalisation. The site may challenge or reject embedded browsers. Same-origin isolation prevents trimming its DOM, changing quality, observing login or measuring its frames. Player controls and availability vary by region and post. Atom never proxies media or assumes adaptive bitrate control.

## RC2 playback

[Official TikTok player messages](https://developers.tiktok.com/docs/en/embed-player) are accepted only from the active frame and the exact TikTok origin. A frame load event alone cannot establish that media is playable. Use the video's own controls. Previous and Next replace the single frame. Closing, hiding or leaving removes it. External links navigate the current tab. Full public URLs are normalised locally without resolving short links, retaining query strings or transferring account data.

Instagram public post display depends on the author's embed permissions and the service. X content uses a separate sandboxed widget document. Widget initialization and actual post display are different outcomes. Both views retain an Open link if rendering fails. Reddit discussions still require the official site. No unofficial API or proxy is used.

## X post rendering, resolved after RC2

Two separate causes. The /post wrapper is sandboxed without allow-same-origin, and in that state widgets.js stops silently before creating the post frame. The old sample post 560070183650213889 has also been removed from X, so it could never have rendered. Adding allow-same-origin to /post was rejected because that page shares Atom's origin and would expose local storage, including the news code, to X scripts.

The viewer now frames platform.twitter.com/embed/Tweet.html, the document that X's official widget itself creates. A live test confirmed visible post text and a SecurityError when that frame tries to read Atom storage. X documents the widget script, not this address, so X could change it without notice. Open on X does not depend on it. /post remains in the Worker but is no longer used by the viewer.

## Reviewed 30 December 2026

- TikTok [Data Portability API](https://developers.tiktok.com/docs/en/data-portability-api-get-started): official, consented export that can include liked and favourite videos, following and watch history. It needs an approved application plus Login Kit approval, typically 3 to 4 weeks. The pages do not state whether Australian accounts are eligible. It does not provide For You. The [Display API](https://developers.tiktok.com/docs/en/display-api-overview) covers only an account's own profile and uploads.
- TikTok players can be [limited per domain](https://developers.tiktok.com/docs/en/embed-player). A 429 was observed identically in RC2, this build and TikTok's own player page.
- Reddit's embed host answered 403 "blocked by network security" to the automated browser. No workaround was attempted. Embedded threads remain unverified.

## Built-in viewing, 31 December 2026

- TikTok's [embed player](https://developers.tiktok.com/docs/en/embed-player) documents listType=playlist and list. A numeric public playlist ID plays the whole playlist in one frame. Verified with sound under Atom's own address. Starting channels were chosen for recent videos. Many public playlists are years out of date, so check dates before adding defaults. For You, Following and search still need TikTok itself: its site refuses framing.
- The earlier 429 results, including TikTok's player opened directly, had no referrer. The same request with a site referrer succeeded and without one returned "request quota exceeded". Loopback addresses are also throttled, so test TikTok under a real host name.
- TikTok creator embeds show ten small previews. Not used, because they are not a real player.
- Instagram creator grids and individual Reels render in a frame. Tapping a post in a grid opens Instagram. The personal feed refuses framing.
- X home and lists refuse framing. X's public timeline widget returned 429 here, so only individual posts are built in.
- Reddit is reported to have ended public RSS in November 2026 and stopped taking new API requests in October 2026. No supported way to read Reddit inside Atom was found.
- The Guardian can answer an RSS request with a browser challenge page. Today does not depend on it.
- WebKit: playback failed in Safari with error 2005 because no referrer was sent. Reproduced with the macOS WebKit engine, old and fixed builds side by side: 429 before, 200 after. Test TikTok in WebKit as well as Chrome.
- TikTok answered 403 to this development connection after many automated checks. Keep provider checks few and spaced out.
- Starting videos are fixed links chosen by hand on 31 December 2026, so the mix ages until it is updated. The playlists are maintained by their creators.
- Instagram: Meta ended the Basic Display API in December 2024. Its remaining APIs serve professional accounts and offer no home feed, so accounts are chosen by hand.
- Reddit: no official way to show a whole community on another site was found. Only single posts can be embedded.
- TikTok player behaviour, measured 31 December 2026. The index parameter only reaches the first 15 videos of a playlist. Loaded without autoplay the player never reports ready and ignores play, so a waiting player has to start muted and be paused. Resuming it mutes it again a moment later. In WebKit, sound turned on without a touch behind it pauses the video, while real taps and swipes are accepted.
- The feed holds about 300 videos: recent ones chosen by hand and the first 15 of selected playlists. public/feed.js lists them.
- WebKit sound test: evaluateJavaScript counts as a user gesture and hid the silent start. Use the gesture-free variant and measure real audio output. TikTok reporting that it is unmuted is not proof of sound.

## Reddit posts inside Atom, 31 December 2026

Posts and comments come from [Open RSS](https://openrss.org/feeds), a nonprofit feed service that lists Reddit among its supported sites. Four services were checked first:

|Service|Finding|Used|
|---|---|---|
|[Open RSS](https://openrss.org/)|Returned genuine posts for all five starting communities, including one 14 minutes old, with text, photos, authors and article links. Thread feeds returned real comments. It identifies itself to the sites it reads and says it respects a site that blocks it.|Yes|
|[Arctic Shift](https://github.com/ArthurHeitmann/arctic_shift)|Allows API use, but answered 500 "Technical difficulties". Its author reported on issue 99 that Reddit had started blocking something and new data had stopped. Nothing recent to verify.|No|
|[Eddrit](https://github.com/corenting/eddrit)|Its README says it mimics Reddit's official clients to bypass rate limiting. Same conflict as Redlib.|No|
|[Hushread](https://hushread.com/)|A reader app. Adding communities is a paid feature and no API was found.|No|

- [Terms](https://openrss.org/terms): personal, noncommercial use, no redistribution. The route therefore needs the private access code and must stay private.
- [Developer guide](https://openrss.org/guides/developers-guide-to-open-rss-feeds): an honest app name, at least 1 to 2 seconds between requests, no repeat before max-age ends, and a stop on 429. The Worker, Cloudflare's cache and the reader each follow this. The guide also asks for a contact in the app name. None is sent yet.
- Freshness: most feeds stated 25 to 31 hours before the next refresh, so expect about one update a day. A list nobody has used lately can be older at first. r/soccer Hot was 5 days old and r/apple Hot 10 days old when first requested.
- A new feed is built on first request and can take four tries, more when the community name is in the wrong case. The reader retries a few times, then keeps what it has.
- Not available: votes, scores, comment counts, replies as a tree, videos, sign-in. Comments are the most recent ones the feed holds, about ten.
- Photos load from Reddit's image hosts only when a post is opened. That loading has not been verified against the real hosts.
- There is no second live provider. When Open RSS fails, saved posts remain and every post still links to Reddit.
