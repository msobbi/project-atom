# Atom · Entertainment. Reengineered.

**RC2 monochrome dock preview** · [Open the preview](https://atom-preview.example.workers.dev/) · Isolated browser preferences. Production remains at RC1. The deployment helper targets the preview unless ATOM_PRODUCTION=yes is explicitly set.


[Launch Atom](https://project-atom.example.workers.dev/) · [Run Diagnostics](https://project-atom.example.workers.dev/diagnostics)

1.0 RC2 is a parked-use field build for the Intel Model 3. Independent project. No Tesla affiliation, driving integration or vehicle state detection. Stop playback before leaving Park. No phone or computer is required for ordinary use after setup.

## First drive through the interface

- Bookmark the launcher. Tap the Atom mark for Home. Settings controls startup, mode, news and local deletion.
- TikTok → For You opens TikTok directly. Log in there if supported. Use Back to return. For a separate, single public player try the TikTok documentation example ID 6718335390845095173. Use Previous and Next or swipe beside the frame. Controls inside it belong to TikTok.
- Pin creators or communities, search official services, or save public X post URLs. These are local lists. Social sites own all personalised timelines and account actions.
- Open News and type the access code supplied separately once. Choose topics and publications in Settings. Data Saver requires Refresh. Expand a summary or open its publisher. Up to 100 bookmarks, 500 read flags, 24 entries per social library.
- Follow [the vehicle procedure](COMPATIBILITY.md) for the first benchmark. See [results](PERFORMANCE.md), [integration review](INTEGRATIONS.md), [architecture](ARCHITECTURE.md), [security](SECURITY.md), [checklist](ROADMAP.md) and [changes](CHANGELOG.md).

## Maintain and redeploy

Node 22+ from this directory. No production npm dependencies. Run npm ci --ignore-scripts then npm test. For live Chrome checks run npm run browser, optionally setting KEY_FILE to a private file whose last line contains the news code. node playback.mjs exercises all clips. node compare.mjs also visits TikTok signed out. These tests use isolated profiles. Test scripts target this deployment by default. To regenerate the original clips use sh samples.sh with FFmpeg and libx264.

Cloudflare hosts the Worker project-atom and its static media. To publish a replacement to that name, select a Cloudflare account with workers.dev enabled and supply CF_ACCOUNT_ID, a scoped Workers Scripts Edit CF_API_TOKEN and NEWS_KEY through private environment injection. Run node deploy.mjs for the preview. Set ATOM_PRODUCTION=yes only to replace production. This replaces that Worker and enables its workers.dev address. Keep the same key to retain browser access. Verify the root, /diagnostics and a private News refresh. Roll back in Workers & Pages → project-atom → Deployments or republish a known Git revision. The initial publication used the connected Cloudflare API. The standalone redeployment script implements the same calls but has not been independently exercised with an API token.

No paid plan or external API subscription was enabled. [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/) include 100,000 daily requests across the account and 10 ms CPU per invocation. The shell and feed requests invoke the Worker. Clips are static assets. A full refresh can use 13 requests. Capacity depends on other usage. Exceeding free quotas can interrupt service. [Pages](https://developers.cloudflare.com/pages/platform/limits/) plus Functions is also viable. [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) alone lacks private server-side feed handling.
