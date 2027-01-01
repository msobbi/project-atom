# Feasibility and access review

|Service|Native in this build|Platform only or blocked|Approval, cost and trust boundary|
|---|---|---|---|
|TikTok|Local queue of explicit video IDs, single official player, previous/next|Actual For You, Following, search, profiles, likes, comments, favourites and account state belong on TikTok|No keys for [Player](https://developers.tiktok.com/docs/en/embed-player). [Login Kit](https://developers.tiktok.com/products/login-kit) grants scoped consent. [Display](https://developers.tiktok.com/docs/en/display-api-overview) lists a consenting creator’s public uploads. Neither grants a live recommendation feed.|
|X|Official search, local account library and public post widget attempt|Home tabs, trends, replies, bookmarks and media on X|[Pay per use](https://docs.x.com/x-api/getting-started/pricing), standard post reads listed at US$0.005 each. Developer project and user OAuth for reverse chronological timeline, distinct from algorithmic For You. Check [endpoint limits](https://docs.x.com/fundamentals/rate-limits) and remaining/reset headers before any integration.|
|Reddit|Local community and thread bookmarks, community-scoped search, New, Top and classic website links|Home, subscriptions, popular, threads, votes, saved, profiles and media on Reddit|Obtain [explicit client approval](https://support.reddithelp.com/hc/en-us/articles/14945211791892-Developer-Platform-Accessing-Reddit-Data), app ID and registered redirect, OAuth and identifying user agent. [Eligible free access](https://support.reddithelp.com/hc/en-us/articles/16160319875092-Reddit-Data-API-Wiki) generally 100 queries/minute per OAuth client averaged over ten minutes. Terms and fees depend on approval.|
|News|Chronological RSS reader, local selection, read history and bookmarks|Article body and subscriptions on publisher sites|Private noncommercial reading only. [Guardian RSS](https://www.theguardian.com/help/feeds). No paid API.|

## TikTok investigation

[For You](https://support.tiktok.com/en/getting-started/for-you/test-for-you) relies on TikTok's own session and recommendation system. Research tools concern qualifying research on public data. Data exports are historical, posting APIs write media, and creator embeds and native playlists have a chosen source. None documents a personalised stream. No supported lightweight web endpoint found. Mobile layout is site-selected and a Lite app cannot run as an MCU web document. [ProxiTok](https://github.com/pablouser1/ProxiTok) is an AGPL-3.0 alternative PHP frontend, provides no supported grant to this private feed and would add hosting and upstream dependencies. No code reused.

A top-level handoff retains the best chance of first-party login, gestures, sound and personalisation. The site may challenge or reject embedded browsers. Same-origin isolation prevents trimming its DOM, changing quality, observing login or measuring its frames. Player controls and availability vary by region and post. Atom never proxies media or assumes adaptive bitrate control.

## RC2 playback

[Official TikTok player messages](https://developers.tiktok.com/docs/en/embed-player) are accepted only from the active frame and the exact TikTok origin. A frame load event alone cannot establish that media is playable. Use the video's own controls. Previous and Next replace the single frame. Closing, hiding or leaving removes it. External links navigate the current tab. Full public URLs are normalised locally without resolving short links, retaining query strings or transferring account data.

Instagram public post display depends on the author's embed permissions and the service. X content uses a separate sandboxed widget document. Widget initialization and actual post display are different outcomes. Both views retain an Open link if rendering fails. No unofficial API or proxy is used.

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
- X home and lists refuse framing, and X's public timeline widget does not draw here. Chosen accounts are read through other services instead, described below.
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
- Superseded the same day: NewsBlur is now asked first. See below.

## Reddit providers, 31 December 2026

The Worker keeps an ordered list of providers. Each returns the same post and comment shape, so one can be added or removed without touching the reader. A provider that asks for a wait is skipped until it ends, and the next one is asked.

|Order|Provider|State|
|---|---|---|
|1|[NewsBlur](https://newsblur.com/api)|Built. Used once a session is stored as the Worker secret NEWSBLUR_SESSION.|
|2|[Open RSS](https://openrss.org/)|Built. Answers a home connection but refused the hosted Worker.|
|-|[Manifold](https://www.manifoldmcp.com/apis/reddit)|Tested, not built in. See below.|
|3|Saved posts|Shown with the time they were last updated.|

NewsBlur:

- Every feed needs a signed-in reader, so one free account is needed. Run `node newsblur.mjs <wrangler folder>` once. It signs in through the documented /api/login, reads each community once with Atom's own code, then stores the session, not the password. Registering an app for OAuth needs a paid plan.
- [Guidelines](https://newsblur.com/api): cite NewsBlur, no advertising, do not hammer the servers. Posts name their source, and a community is asked again after 30 minutes at the earliest.
- NewsBlur [reads Reddit through RedListen](https://forum.newsblur.com/t/reddit-rss-feeds-are-back-on-newsblur/13966), about hourly. Quiet communities get every post, the busiest a share. Hot and Top return the same as New, so the reader hides sorting for these posts.
- Best of today. NewsBlur sends no votes and its Top feed is the newest posts, so a true ranking is not possible. The Worker reads up to 60 posts and sends 20: the last 24 hours first, and posts with a photo or a story ahead of text only. Checked against votes in one Manifold sample: such posts beat text posts in 74% of r/soccer pairs and 97% of r/movies pairs. The other three had too few posts to tell. The mixed feed shows only the last 24 hours, one community also shows older posts, and New behind ••• is plain newest first. Open RSS, when it answers, gives Reddit's real Top today.
- A free account follows up to 64 sites. A missing community is followed on first use. A thread is followed only while its comments are read, then removed.
- The formats were taken from NewsBlur's [open source server](https://github.com/samuelclay/NewsBlur). Votes and comment counts are not in the feed.
- Live check, 31 December 2026: 20 real posts from each of the five communities, and real comments on a r/soccer thread. The newest posts were 2 to 17 hours old: r/TeslaAustralia 2.5, r/psg 3.5, r/movies 8, r/apple 13, r/soccer 17. Newer posts existed on Reddit, so NewsBlur trails behind for busy communities. Photo addresses were present, and their loading was not checked.
- A wait stored by the earlier version belonged to Open RSS and stopped every provider. It now holds Open RSS only.

Manifold: a trial call returned 56 real posts from all five communities, the newest two minutes old, for an estimated 5 credits. It is left out for three reasons. Its terms license the service for internal business purposes and forbid building a product that makes the data available to others. Posts carry no photos. The free 250 credits a month cover about 50 refreshes of five communities. Ask Manifold before adding it.

## Instagram, removed 31 December 2026

Meta's [Instagram API](https://developers.facebook.com/docs/instagram-platform/) serves professional accounts and has no home feed. Its public creator grids open Instagram when a post is tapped, and the personal feed refuses framing. Private APIs and stored logins were ruled out. Sports took its place. README.md has the reasons.

## SportScore, 31 December 2026

Checked with real answers from a Mac and from Cloudflare. [Developer pages](https://sportscore.com/developers/), [football API](https://sportscore.com/football-api/), [terms](https://sportscore.com/terms/).

- Free, no key or card. A visible, followable "Powered by SportScore" link is required on every screen with its data. Name the program in the User-Agent. About 10,000 requests a day and 15 a second per address.
- One competition per fixtures request. The unfiltered list stops at 200 matches and left out Ligue 1 on a busy Saturday, so each competition is asked separately. Thirty at once lost competitions. Three at a time did not. An uncached day takes about 3 seconds, and the last one is shown meanwhile.
- An Australian day covers two UTC dates, so both are asked for.
- Line-ups give a line (goalkeeper, defence, midfield, forward) and shirt number, not positions on the pitch. Atom places players by line and says so. Many matches have no line-up, events or statistics.
- Events and statistics can disagree with each other in SportScore's own data. Atom shows both as sent. Squads can list a player twice under two spellings.
- Outside football a match is looked up by team names, which can return another meeting. Atom compares the start time and shows no details when it differs. Cricket has scores and results but no scorecards or series tables. Basketball has quarters, statistics and tables. Tennis has fixtures and results.
- Badges are 1500 pixel images, about 9 MB each once decoded, so none are shown.

## Personalised TikTok, 31 December 2026

- No official permission returns For You, Following, likes or saves. [Login Kit](https://developers.tiktok.com/products/login-kit) and the [scope list](https://developers.tiktok.com/doc/tiktok-api-scopes) cover profile details and the user's own public videos. [Display API](https://developers.tiktok.com/doc/display-api-overview) is the same.
- [TikTok-Api](https://github.com/davidteather/TikTok-Api) states it has no user-authenticated routes. It needs Python, an automated browser and a cookie from tiktok.com, so it would also need a computer running.
- tiktok.com refuses to be framed, so For You cannot appear inside Atom. Working around that is not acceptable.
- Practical answer: open tiktok.com/foryou as a full page. TikTok's own [QR sign-in](https://www.tiktok.com/login/qrcode) is scanned with a phone, so nothing is typed in the car. Whether it works and stays signed in on MCU2 needs the car.
- [Data Portability API](https://developers.tiktok.com/doc/data-portability-api-get-started) can export likes and favourites but needs two approvals, about 3 to 4 weeks. The manual export needs none. tiktok.mjs reads that file. It has only been tested with sample data, since no real export was available.
- Atom For You plays public videos in TikTok's official player. The accounts were read once from their public embed pages, so new uploads do not appear by themselves. The player shows captions, creator, and like and comment counts, but not the comments.

## X accounts, checked 1 January 2027

Atom draws recent public posts from chosen accounts itself. It is not X's For You, which opens only on x.com.

|Source|Result|Use|
|---|---|---|
|[Weir](https://weirapp.io/pricing)|2,000 free credits a month with no card, and a hard stop when they run out. Returned genuine recent posts, also through Cloudflare.|First|
|[Open RSS](https://openrss.org/)|Needs a free token. Returned recent posts from a home connection. It has answered 503 to requests from Cloudflare, so it was tried and taken out.|No|
|X timeline embeds|Lists stop with "hydrateRoot is not a function". Account timelines answered 429.|No|
|X single post embed|Works.|Videos and full posts|
|[Bright Data](https://brightdata.com/products/web-scraper/twitter)|Sells CAPTCHA and bot-check bypass, and its [free tier](https://docs.brightdata.com/general/account/billing-and-pricing/free-tier) has no automatic stop.|No|
|[RSSHub](https://github.com/DIYgod/RSSHub)|Reads X through its private interface.|No|
|Official X API|Pay per use.|No|

- Weir is [not licensed by X](https://weirapp.io/about) and does not say how it collects posts. Its own [article](https://weirapp.io/blog/how-to-scrape-twitter) says X's terms forbid scraping. Anyone hosting a copy should decide whether that suits them. Without a Weir key, Atom never contacts it.
- One search covers up to ten accounts and asks only for posts newer than the last look. Atom looks when X is opened, at most every half hour by itself. Nothing polls.
- Free credits are spread over the month: 200 to start with, then an even share of the rest for each day. Atom stops at that share, and does not search at all on an account that holds bought credits. The monthly count is behind •••.
- [Paying accounts are served first](https://weirapp.io/status), so a free search may have to wait. Atom asks again a few times, then shows saved posts with their time.
- Accounts that post very often use the most credits, so they are left out of the starting list.

## RedListen for Reddit, 1 January 2027

- Why: NewsBlur's shared monthly Reddit allowance [ran out](https://forum.newsblur.com/t/reddit-feeds-not-updating/14034) on 31 December 2026. r/soccer was 44 hours behind while NewsBlur still reported success. NewsBlur reads Reddit through RedListen, so Atom now asks RedListen first.
- [Free plan](https://redlisten.com/docs): 1,000 requests and 50,000 results a month, 30 requests a minute. It [pauses at the limit and bills nothing](https://redlisten.com/terms). redlisten.mjs refuses a key on a paid plan.
- Top and Hot are ranked on current votes. Atom asks for the top 25 of the last day, one request for each community, then waits three hours (New waits one). A community with fewer than 10 posts that day adds the week's best underneath, for one more request.
- When the month is used, RedListen rests and NewsBlur, then Open RSS, take over.
- RedListen is not affiliated with Reddit and has not been approved by it. Its terms allow showing the data inside one's own product, and forbid passing it on in bulk, so the route stays behind the access code. Anyone hosting a copy should decide whether that suits them.
