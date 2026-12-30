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
- [ ] Revisit personalised TikTok only if supported grants become available. Instagram personal access remains platform-only.
- [ ] Reddit requires approved client access before implementing bounded posts, lazy media, threaded comments and OAuth actions. X API spending is disabled.
- [ ] Release 1.0 after vehicle validation and regression triage.

## Next

- [x] Verify that X posts really display, on desktop.
- [x] 12-hour clock that turns over on the minute and is correct on wake.
- [ ] Update the launcher reference images and hashes for the 12-hour clock. Until then design/check.mjs reports the four home screens, atom.js and atom.css as changed.
- [ ] Test X posts in the car.
- [ ] TikTok likes and favourites through the Data Portability API, if Australian accounts qualify.
- [ ] Repeat the live TikTok playback test once its rate limit clears.
