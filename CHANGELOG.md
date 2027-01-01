# 1.0.0-rc.1 · 30 December 2026

First parked field release on Cloudflare Workers. Five-tile launcher, persistent modes, public TikTok queue, X embed attempt, Instagram creator and Reddit community shortcuts, private RSS reader, 12 diagnostic clips and copyable compatibility report.

Known limits include external account handoffs, browser-local storage, possible publisher or widget failures, short synthetic clips, no vehicle Park signal, no verified MCU2 results and no supported native For You API. See ROADMAP.md for the outstanding release checks.

# 1.0.0-rc.2 · 30 December 2026

Monochrome clock and compact dock. Expanded saved libraries and landscape single-post viewer, explicit public TikTok example, Instagram post and Reel links, X account shortcuts, Reddit community search and thread bookmarks. One compressed HTML response for the interface. Added connection loss behaviour and bounded news pagination. See PERFORMANCE.md for constrained tests and limitations.

# Unreleased · after RC2

The home screen has one visible change: the clock is 12-hour with a small am/pm in the date's size and colour. index.html and mark.svg are untouched.

- Clock: turns over on the minute and corrects itself as soon as the screen wakes. RC2 updated 60 seconds after load, so it could run up to a minute late.
- Built in, not links: TikTok opens straight into a playing video in TikTok's official player. Instagram opens on a creator's latest posts, and saved Reels play in place. Add a playlist link to add a channel. Nothing autoplays without a tap or in Data Saver.
- TikTok: fixed the "rate limited" failures. TikTok meters players per website and Atom was hiding its address, which put it in an exhausted anonymous pool. Atom now sends its origin to TikTok only.
- TikTok in Safari: fixed "Watch this video on TikTok" and failed playback. WebKit ignores a frame's referrer policy when an empty frame is added first and pointed at TikTok afterwards. The player now joins the page with its address already set.
- TikTok is a feed you swipe. Up brings a random video from your creators, down goes back, a tap pauses. No creator twice in a row and no repeats until everything has been shown. Finished and unavailable videos move on by themselves. The Next and Previous buttons are gone.
- TikTok: the next video waits muted and paused behind the current one, so a swipe starts it in under 0.1 s on a desktop, also at 6x CPU slowdown. Balanced mode only. Performance and Data Saver load one player at a time.
- TikTok: opens with sound on and keeps it from one video to the next. Safari only allows sound after a touch on the video, so there the status says to tap for sound.
- TikTok: 14 food, mukbang and tech creators to start with. The library lists creators, and removing one removes it from the feed.
- X reopens where it was left.
- Library: paste several accounts or links at once, separated by spaces or commas.
- Reddit: starts with r/soccer, r/apple, r/psg, r/movies and r/teslaaustralia.
- Reddit: communities can now be read inside Atom. One mixed feed, a tab for each community, Hot, New and Top today, post text, photos and comments, with no Reddit sign-in. Public posts through Open RSS, usually refreshed about once a day. It uses the same private code as News. The saved library is under ••• as Edit communities.
- Reddit and News: one simple look. A single row of words, then plain headlines without boxes. Search, sorting, refresh and saved stories sit behind •••. A story opens on its own and Back returns to the same place. Status messages appear only when something needs attention.
- News: Soccer, PSG, Apple, Movies and Tesla sections, fetched only when opened. These are news sites, not Reddit posts.
- News: opens on Today with Breaking & latest, Melbourne, Sydney and Technology. New sources: ABC News, The Age, The Sydney Morning Herald, Ars Technica, TechCrunch, 9to5Mac and WIRED. City sections lead with stories that name the city. Only the feeds behind the current view are fetched.
- X: public posts now show their real content. The viewer frames X's own embed document on X's origin, sandboxed. Open on X remains.
- News: up to four feeds per request, a 25 second limit on stalled requests, and feeds that already arrived are kept when leaving the screen.
- Players: flicking through a queue loads only the post you stop on. Offline notices are no longer overwritten.
- Links: accepts Instagram /user/reel/ and /reels/ links, X photo and mobile links, TikTok photo posts, Reddit comment permalinks and u/ profiles, and links typed without https.
- Startup: an unchanged page revalidates with an ETag instead of downloading again.
- Diagnostics: network checks stop after 60 seconds on a dead connection.
- Tests: resilience.mjs (stubbed faults, no provider contact) and x-test.mjs (live).
- Reddit: NewsBlur is asked first and Open RSS second. Saved posts show when they were last updated. Needs a one-time NewsBlur sign-in on a computer, never in the car.
- Reddit: opens on today's posts, with photos and stories first. New is behind •••.
- Reddit: a provider that asks for a wait is left alone until it ends, also after a reload.
- Sports replaces Instagram. Live scores, fixtures, results, tables, top scorers, line-ups on a pitch, match events and statistics, head to head, club pages and search. Paris Saint-Germain is followed to start with. Scores can be hidden until asked for. Football first, with basketball, cricket and tennis behind •••. Data from SportScore.
- Sports: a match shows posts about it from r/soccer, and r/psg when PSG plays, through the existing Reddit reader.
- TikTok: the feed is now called Atom For You, says it is picked by Atom, and can be steered by eight interests, likes and saves kept on the device. The real For You is one tap away on tiktok.com, with TikTok's own scan-with-your-phone sign-in.
- TikTok: likes and favourites from TikTok's official data export can be added once with tiktok.mjs.
- TikTok: fixed quick flicks being ignored while the next video was waiting to load.
- Instagram is removed from the dock, library, security policy and tests. It offered no supported way to show a personal feed. README.md explains the change.
- X: recent public posts from chosen accounts, drawn by Atom in tabs by topic. Reads through Weir's free monthly credits, then Open RSS, then saved posts. Photos, quoted posts, links, bookmarks and spoiler hiding. Videos play in X's own single post frame. A monthly credit count is behind •••.
- Sports: opens without an access code, since its scores are public.
- Reddit: today's most upvoted posts through RedListen's free plan, with NewsBlur and Open RSS behind it. A quiet community adds the week's best.
- X: reads only through Weir, then saved posts. Open RSS is gone from X, as it refuses Atom's server. It stays as Reddit's last fallback.
