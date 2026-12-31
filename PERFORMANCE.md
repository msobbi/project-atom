# Field baseline · 30 December 2026

Live HTTPS, isolated headless desktop Chrome 159, 1200×720 touch emulation. Single observations, variable network and concurrent testing. No MCU2 measurements yet.

## Native

The launcher shell, script, stylesheet and vector art total **4,965 bytes** gzipped individually by Node. Target below 100 KB. Final live cold DOM ready 496 ms, load 621 ms and 6,366 transferred bytes from Navigation and Resource Timing. Reload 146 ms, 148 ms and 1,103 bytes. These include protocol estimates. The 2 million iteration integer probe took 4.3 ms. 60 animation intervals averaged 60 fps, worst 16.8 ms. Three round trips measured 116, 120 and 118 ms. Effective 512 KiB throughput measured 13 Mbps.

Heap snapshots from performance.memory went from 2.93 MB cold to 7.77 MB after 30 route visits including first feature imports and a settings reload. They do not establish a leak or a stable plateau. The browser test exercised persistent mode selection, all five modules six times each, all 13 feeds, bookmarks, read marking, diagnostics and leaving playback. Longer steady-state memory and physical touch tests remain open.

## Official embedded player

TikTok documentation post 6718335390845095173 rendered its creator and controls. A fresh run measured about 1.44 MB of completed response bodies through six seconds after opening the embed. The parent target reported 13 ms of script time and 2.76 MB JS heap. Cross-process iframe work is excluded from these two parent values. Returning Home left one top-level frame. No video-frame stats are available to the parent. This check did not verify sound or continuous social playback.

## External website

Signed-out TikTok /foryou in a separate fresh page returned HTTP 200. DOM ready 745 ms. Six seconds later about 5.60 MB of completed response bodies, 1.37 seconds of target script time and 88.5 MB target heap. Body totals use Playwright requestfinished and exclude pending transfers. This supports testing page overhead as a bottleneck. Different content, login state and frame processes prevent a controlled playback comparison. No speedup is attributed to a top-level handoff. Other signed-in sites remain unbenchmarked.

## Playback

Six seconds of original silent, low-complexity motion per H.264 MP4. Samples are dedicated to the public domain under CC0 1.0 by the project to the extent rights exist. Each row below is a separate run from playback.mjs. Additional 480p30 runs during navigation tests dropped 16, 0 and 12 frames out of 180 with 2, 0 and 2 waits respectively. Repeat in the car before tuning. These tests mix network, scheduling, decoding and presentation.

~~~text
360 24 complete / 0 dropped of 144, 0 waits, 6621.9 ms elapsed, startup 619.2 ms
360 30 complete / 0 dropped of 180, 0 waits, 6548.6 ms elapsed, startup 549 ms
360 60 complete / 1 dropped of 360, 0 waits, 6480.5 ms elapsed, startup 478.6 ms
480 24 complete / 0 dropped of 144, 0 waits, 6518.2 ms elapsed, startup 517.6 ms
480 30 complete / 0 dropped of 180, 0 waits, 6149.7 ms elapsed, startup 149.2 ms
480 60 complete / 1 dropped of 360, 0 waits, 6447.4 ms elapsed, startup 446 ms
720 24 complete / 0 dropped of 144, 0 waits, 6456.9 ms elapsed, startup 456.2 ms
720 30 complete / 0 dropped of 180, 0 waits, 6570.9 ms elapsed, startup 569.9 ms
720 60 complete / 13 dropped of 360, 1 waits, 6473.3 ms elapsed, startup 467.1 ms
1080 24 complete / 0 dropped of 144, 0 waits, 6452.2 ms elapsed, startup 451.3 ms
1080 30 complete / 0 dropped of 180, 0 waits, 6541.1 ms elapsed, startup 539.3 ms
1080 60 complete / 1 dropped of 360, 0 waits, 6621.6 ms elapsed, startup 619.5 ms
~~~

## Throttled desktop comparison

Four touch layouts passed the News navigation check at 1200×720, 960×540, 800×480 and 390×844 without page overflow. The first draft failed startup because the date element was absent. Fixed before sharing.

node stress.mjs runs a fresh Chrome profile, 1100×660, 6× CPU throttle and network shaping set to 150 ms, 2 Mbps down and 0.5 Mbps up. ORIGIN overrides the main address. Numbers represent browser settings, not calibrated Tesla emulation. A click to the next observed controls is measured at animation callbacks. This excludes panel latency. Heap samples follow forced garbage collection. No login or feed data in this run. An initial test raced the Home transition, so the harness now waits for the launcher.

RC1 cold load 830 ms, first contentful paint 608 ms. Warm navigation median 12.7 ms, p95 19.6 ms. At visits 5, 50 and 100 the listener count stayed at 29 and nodes at 337. Heap increased from 2,754,268 to 2,785,016 bytes. 480p30 dropped one frame on the first pass and zero on the second. 720p30 dropped zero on both.

node player-test.mjs uses an isolated test browser to tap the official TikTok sample. Waiting for video before tapping timed out. With a tap it completed at 10.495 s, 576×1024 and 0 dropped of 314. Only the top frame remained after Home. The test driver can observe the public player separately. Atom cannot read the cross-origin player. CPU/network shaping on the main browser target does not guarantee identical restrictions on a separate iframe process or hardware decoder.

Final monochrome preview, same throttle settings, single run. 4,625 gzip bytes. Cold load 774.5 ms, first contentful paint 700 ms. Warm click-to-controls median 12.6 ms, p95 14.4 ms. The first TikTok view took 178 ms and first News 329.5 ms. Visits 5, 50 and 100 showed 241 nodes and 29 listeners, with heap from 2,751,792 to 2,786,468 bytes. Synthetic 480p30 and 720p30 each completed with zero drops in 180 frames. Variance and different page content preclude a speedup claim.

## RC2 stress checkpoint

extreme.mjs used 16× CPU throttle, 600 ms network latency, 384/96 kbps, GPU disabled and a requested 64 MiB V8 old-space cap. This is synthetic pressure. Browser-level throttling does not reproduce vehicle hardware or guarantee equivalent limits in isolated frame processes.

|Single desktop runs|Previous dock|First single-response build|
|---|---:|---:|
|Cold load|1985 ms|1493 ms|
|First TikTok interface|719 ms|18 ms|
|First News interface|1347 ms|17 ms|
|Warm median across remaining visits|27.9 ms|15.2 ms|
|Warm p95|55.4 ms|40.7 ms|

250 visits completed for each run. DOM nodes and listeners were stable at each checkpoint within each build. Post-GC heap rose by about 42 KB from visit 5 to 250 on the first combined build. Screen opening excludes downstream providers and feeds. In a separate player test with 16× and 384 kbps settings the 576×1024 TikTok example completed 10.495 seconds, 4 drops of 314 frames. No private account or actual MCU2 measured.

Latest preview HTML measured 12,906 gzip bytes including all five interfaces. Live checks confirmed a public Instagram sample, TikTok play and pause, retry and removal, local libraries, scoped Reddit search selection, all 13 RSS feeds, bounded pagination and cached read state after simulated disconnect. X widget script initialized but sample post content was not confirmed. Use Open on X.

## After RC2 · 30 December 2026

Desktop Chrome 159 on a Mac with synthetic throttling. Not vehicle results.

RC2 and the new build, three runs each: 16× CPU, 384/96 kbps, 600 ms latency, GPU disabled, 64 MiB old-space cap, loopback server with gzip, stubbed publishers answering after 250 ms.

|Measure|RC2|New|
|---|---:|---:|
|Reopen Atom, bytes transferred|13,206|300|
|Reopen Atom, load|935–941 ms|710–730 ms|
|All 13 feeds refreshed|4,456–4,462 ms|1,395–1,485 ms|
|Worker requests per refresh|13|4|
|Players started by 8 quick Next taps|9|2 or fewer|
|Cold load|1,145–1,149 ms|1,139–1,155 ms|
|Launcher, gzip|12,906 B|13,425 B|

extreme.mjs, single runs on the same machine, RC2 then new: cold load 1472 and 1497 ms, warm median 15.1 and 13.2 ms, p95 38.4 and 30.5 ms. Treat those differences as noise. 480p30 and 720p30 dropped 0 of 180 in both. Nodes and listeners stayed at 243 and 29. Post-GC heap rose about 49 KB from visit 5 to 250 in the new build, 45 KB in RC2.

design/check.mjs: News alternates between 0 and 104 differing pixels on untouched RC2 source, at most 3 of 255 levels on rounded corners. Five runs of each build produced the same two renderings. References and checks were not changed.

Not verified: TikTok live playback in this session (rate limited), Worker CPU time for grouped feeds on Cloudflare, and anything on MCU2.

## Sports and Atom For You · 31 December 2026

Desktop Chrome, not the car. First page 18,966 gzip bytes, down from 19,462 before the TikTok lists moved to a file loaded on demand. Sports is 8,688 bytes and loads only when opened. At 6x CPU slowdown with real SportScore answers from disk: first open 239 ms, again 73 ms, taps 18 to 38 ms, scrolling 17 ms median and 29 ms worst, heap 2.7 MB. No requests after leaving. One hundred app visits had a 14 ms median and no growth in documents, nodes or listeners. The 480p and 720p clips dropped 0 of 180 frames.
