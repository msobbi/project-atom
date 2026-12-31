# Security and privacy

The URL, static UI and diagnostics are public. Local collections are per browser and have no cloud sync. News retrieval requires a randomly generated bearer code stored as a Worker secret and in local storage after entry. It is scoped to fixed public feed requests. Do not reuse a password. A person with browser access can see stored items and potentially the code. Rotate NEWS_KEY and redeploy if disclosed. Never commit the access file, tokens or diagnostic exports.

The Worker accepts GET and HEAD. There is no cookie-based Atom account, social token, state-changing API or OAuth callback. Cross-origin access is not enabled. A custom header gates RSS. Publisher requests never forward credentials. Input validation restricts post IDs, usernames and publisher links. News text is escaped, scripts are same-origin in the shell, framing is restricted, and X widgets have their own sandboxed document. A provider may reject embeds. TLS, HSTS, no-referrer and a restrictive permissions policy apply to Worker responses.

Cloudflare and publishers can process necessary request metadata. Loading a social embed or following a link contacts the named service. Atom does not upload diagnostic results or collect passwords. Use each provider’s own logout and clear site data separately on shared vehicles. Delete Atom data before transferring the car. If storage is unavailable, use browser controls. A future account integration needs consent, minimum scopes, state and PKCE, secure server-side token handling and revocation before release.

TikTok frames receive Atom's origin as the referrer, never a path. TikTok meters embeds per website and rejects anonymous ones. Instagram and X frames still receive no referrer. Tapping TikTok or Instagram now contacts that service immediately, except in Data Saver.

The X frame uses allow-same-origin only because it is served from platform.twitter.com. Never add that flag to a page served by Atom. Its messages are accepted only from the active frame and that exact origin, and can only change the status text.

## Reddit reader

/reddit needs the same access code as /feeds. Community names, post IDs and titles are checked against strict patterns, and only fixed openrss.org addresses can be requested. Redirects are followed only within Open RSS's Reddit feeds. Post content is reduced to plain text in the Worker and escaped again in the page. Photos are limited by the Content Security Policy to preview.redd.it, external-preview.redd.it and i.redd.it, and are loaded without a referrer. The policy also allows scripts from Atom's own address, because the reader is a separate file fetched when Reddit is opened.
