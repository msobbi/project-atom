const files = /*PACK*/ {};
const guardian = [
  "environment/electric-cars",
  "technology/apple",
  "technology/artificialintelligenceai",
  "technology/data-computer-security",
  "au/technology",
  "games",
  "film",
  "australia-news",
  "world",
  "business",
];
const feeds = guardian
  .map((s) => "https://www.theguardian.com/" + s + "/rss")
  .concat(
    ["technology", "world", "business"].map(
      (s) => "https://feeds.bbci.co.uk/news/" + s + "/rss.xml",
    ),
  );
function clean(text) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(
      /&(lt|gt|amp|quot|apos|#39|#x27|#8217|nbsp);/g,
      (_, k) =>
        ({
          lt: "<",
          gt: ">",
          amp: "&",
          quot: '"',
          apos: "'",
          "#39": "'",
          "#x27": "'",
          "#8217": "’",
          nbsp: " ",
        })[k],
    )
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function parse(xml, i) {
  return xml
    .split("<item>")
    .slice(1, 17)
    .map((s) => {
      let field = (k) =>
        clean((s.split("<" + k + ">")[1] || "").split("</" + k + ">")[0]);
      let desc = field("description").split("Continue reading")[0];
      return {
        title: field("title").slice(0, 250),
        url: field("link"),
        date: Date.parse(field("pubDate")),
        summary: desc.length > 220 ? desc.slice(0, 217) + "…" : desc,
        source: i < 10 ? "The Guardian" : "BBC News",
      };
    })
    .filter(
      (a) =>
        a.title &&
        a.date &&
        /^https:\/\/www\.(theguardian\.com|bbc\.(co\.uk|com))\//.test(a.url),
    );
}
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' https://www.tiktok.com https://www.instagram.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
export default {
  async fetch(req, env) {
    const u = new URL(req.url),
      p = u.pathname,
      params = u.searchParams;
    function send(
      body,
      type = "text/plain",
      status = 200,
      policy = csp,
      cache = "no-store",
    ) {
      return new Response(body, {
        status,
        headers: {
          "content-type": type + "; charset=utf-8",
          "content-security-policy": policy,
          "cache-control": cache,
          "referrer-policy": "no-referrer",
          "x-content-type-options": "nosniff",
          "permissions-policy": "camera=(), microphone=(), geolocation=()",
          "strict-transport-security": "max-age=31536000",
        },
      });
    }
    if (req.method !== "GET" && req.method !== "HEAD")
      return send("Method not allowed", "text/plain", 405);
    if (p === "/probe") {
      let b = new Uint8Array(params.get("n") === "524288" ? 524288 : 0);
      for (let n = 0; n < b.length; n += 65536)
        crypto.getRandomValues(b.subarray(n, n + 65536));
      return send(b, "application/octet-stream");
    }
    if (p === "/feed") {
      if (!env.NEWS_KEY || req.headers.get("X-Atom-Key") !== env.NEWS_KEY)
        return send("Private", "text/plain", 403);
      let i = Number(params.get("i"));
      if (!Number.isInteger(i) || !feeds[i])
        return send("Unknown", "text/plain", 400);
      try {
        let r = await fetch(feeds[i], {
          headers: {
            Accept: "application/rss+xml, application/xml, text/xml, */*;q=0.5",
            "User-Agent":
              "AtomReader/1.0 (+https://github.com/msobbi/project-atom)",
          },
          redirect: "manual",
          cf: {
            cacheEverything: true,
            cacheTtlByStatus: { "200-299": 900, "400-599": 0 },
          },
          signal: AbortSignal.timeout(9000),
        });
        if (r.status === 302 || r.status === 301) {
          let dest = new URL(r.headers.get("Location"), feeds[i]);
          if (
            dest.origin !== new URL(feeds[i]).origin ||
            !dest.pathname.endsWith("/rss")
          )
            throw Error();
          r = await fetch(dest.href, {
            headers: {
              Accept:
                "application/rss+xml, application/xml, text/xml, */*;q=0.5",
              "User-Agent":
                "AtomReader/1.0 (+https://github.com/msobbi/project-atom)",
            },
            redirect: "manual",
            cf: {
              cacheEverything: true,
              cacheTtlByStatus: { "200-299": 900, "400-599": 0 },
            },
            signal: AbortSignal.timeout(9000),
          });
        }
        if (!r.ok || Number(r.headers.get("content-length")) > 1000000)
          throw Error("upstream " + r.status);
        let xml = await r.text();
        if (xml.length > 1000000) throw Error("upstream " + r.status);
        let items = parse(xml, i);
        if (!items.length) throw Error("empty " + r.status + " " + xml.length);
        return send(
          JSON.stringify(params.has("small") ? items.slice(0, 5) : items),
          "application/json",
        );
      } catch (e) {
        return send("Feed unavailable", "text/plain", 502);
      }
    }
    if (p === "/post" && /^\d{1,22}$/.test(params.get("id"))) {
      const author = params.get("author") || "i";
      if (!/^(?:\w{1,15}|i\/web)$/.test(author))
        return send("Invalid author", "text/plain", 400);
      return send(
        '<body style="background:#080e16"><blockquote class="twitter-tweet" data-theme="dark" data-dnt="true"><a target="_blank" rel="noreferrer" style="color:white" href="https://twitter.com/' +
          author +
          "/status/" +
          params.get("id") +
          '">View post on X</a></blockquote><script async src="https://platform.twitter.com/widgets.js"></script>',
        "text/html",
        200,
        "sandbox allow-scripts allow-popups; default-src https://*.twitter.com https://*.twimg.com https://*.x.com; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'",
      );
    }
    if (p === "/diagnostics")
      return Response.redirect(u.origin + "/#diagnostics", 302);
    let path = p === "/" ? "/index.html" : p;
    if (Object.hasOwn(files, path))
      return send(
        files[path],
        {
          js: "text/javascript",
          css: "text/css",
          html: "text/html",
          svg: "image/svg+xml",
        }[path.split(".").pop()],
        200,
        csp,
        path === "/index.html" ? "no-cache" : "private, max-age=300",
      );
    return send("Missing", "text/plain", 404);
  },
};
