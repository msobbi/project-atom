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

- [ ] Owner field report in Park. Validate sound, touch, autoplay, fullscreen, login, sleep/wake, Wi-Fi and cellular.
- [ ] Extended playback, memory plateau after repeated navigation, and visual tuning at actual browser dimensions.
- [ ] Revisit personalised TikTok only if supported grants become available. Instagram personal access remains platform-only.
- [ ] Reddit requires approved client access before implementing bounded posts, lazy media, threaded comments and OAuth actions. X API spending is disabled.
- [ ] Release 1.0 after vehicle validation and regression triage.

## Pause checkpoint · RC2

- [x] Monochrome dock and the five revised views on https://atom-preview.example.workers.dev/
- [x] Run severe throttling comparison and offline navigation. See PERFORMANCE.md.
- [x] Verify X post display beyond the fallback on desktop.
- [ ] Test X post display in the vehicle when available.
- [ ] Production remains RC1. Automatic review declined promotion without explicit approval. Keep using preview.

## Needs an owner decision

- [x] Clock: 12-hour with am/pm, on the minute, and correct on wake.
- [ ] Approve new launcher reference images and hashes for the 12-hour clock. Until then design/check.mjs reports the four home screens, atom.js and atom.css as changed.
- [ ] TikTok likes and favourites through the Data Portability API, if Australian accounts qualify. Needs an application and new controls.
- [ ] Publish this build to the preview address for parked testing.
- [ ] Repeat the live TikTok playback test once the rate limit clears.
