# Engineering checklist

## Completed

- [x] Investigate social authorisation, hosting and MCU evidence. Maintain integration matrix.
- [x] Build and deploy shell, settings, local libraries, RSS reader and diagnostic tools.
- [x] Test private feed gate, sanitisation, bounds, bundle and samples. Verify HTTPS deployment and 30 desktop app visits.
- [x] Validate one public TikTok player and signed-out official page separately.

## Failed experiments and fixes

- [x] AI tag URL returned 404. Corrected using publisher feed metadata.
- [x] Cloudflare rejected the initial RSS redirect policy. Constrained manual redirects and sent explicit RSS accept headers after upstream 406 responses. Confirmed all 13 sources.
- [ ] Reproduce intermittent waits and frame drops on actual MCU2. Compare warm and cold results.
- [x] X post rendering under sandbox on desktop. See INTEGRATIONS.md. Tesla cookie settings are still untested.

## Blocked and upcoming

- [ ] Field report from the car in Park. Validate sound, touch, autoplay, fullscreen, login, sleep/wake, Wi-Fi and cellular.
- [ ] Extended playback, memory plateau after repeated navigation, and visual tuning at actual browser dimensions.
- [ ] Revisit personalised TikTok only if supported grants become available.
- [ ] Reddit requires approved client access before implementing bounded posts, lazy media, threaded comments and OAuth actions. X API spending is disabled.
- [ ] Release 1.0 after vehicle validation and regression triage.

## Next

- [x] Verify that X posts really display, on desktop.
- [x] 12-hour clock that turns over on the minute and is correct on wake.
- [x] Update the home reference images and hashes for the 12-hour clock.
- [x] Recent posts from chosen X accounts inside Atom, within free limits. Checked with genuine posts through Cloudflare on 1 January 2027.
- [ ] Test X posts in the car.
- [ ] TikTok likes and favourites through the Data Portability API, if Australian accounts qualify.
- [x] Play the TikTok feed with sound in Chrome and in the macOS WebKit engine.
- [ ] Test swiping, sound and smoothness in the car.
- [x] Import likes and favourites from a personal TikTok data file. Tested with sample data only.
- [x] Reddit through NewsBlur, with Open RSS and saved posts behind it.
- [x] Reddit's best of today by votes, through RedListen's free plan, with NewsBlur now second.
- [x] Replace Instagram with Sports.
- [x] Atom For You: interests, likes and saves.
- [ ] Watch a live match in Sports. None was on while it was built, so live updates are tested with stand-in data.
- [ ] In the car: TikTok's QR sign-in, whether it lasts, and Sports on a phone connection.
- [ ] Approve new reference images for the home, TikTok, Reddit and News screens. On the home screen only the second icon and its label differ.
