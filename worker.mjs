const files = /*PACK*/ {},
  build = /*BUILD*/ "";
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
    // Today page: latest and top, Melbourne, Sydney, then technology.
    [51120, 45910, 8057136].map(abc),
    "https://www.theage.com.au/rss/national/victoria.xml",
    abc(8055316),
    "https://www.smh.com.au/rss/national/nsw.xml",
    "https://feeds.arstechnica.com/arstechnica/index",
    "https://techcrunch.com/feed/",
    "https://9to5mac.com/feed/",
    "https://www.wired.com/feed/rss",
    // Personal topics: soccer, PSG, Apple, movies, Tesla.
    "https://www.theguardian.com/football/rss",
    "https://feeds.bbci.co.uk/sport/football/rss.xml",
    "https://psgtalk.com/feed/",
    "https://feeds.macrumors.com/MacRumors-All",
    "https://www.slashfilm.com/feed/",
    "https://variety.com/v/film/feed/",
    "https://thedriven.io/tag/tesla/feed/",
    "https://www.teslarati.com/feed/",
  );
const publishers = [
  "ABC News",
  "ABC News",
  "ABC News",
  "The Age",
  "ABC News",
  "The Sydney Morning Herald",
  "Ars Technica",
  "TechCrunch",
  "9to5Mac",
  "WIRED",
  "The Guardian",
  "BBC Sport",
  "PSG Talk",
  "MacRumors",
  "SlashFilm",
  "Variety",
  "The Driven",
  "Teslarati",
];
function abc(id) {
  return "https://www.abc.net.au/news/feed/" + id + "/rss.xml";
}
function decode(text) {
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
    .replace(/&#(\d{2,6});/g, (_, n) => String.fromCodePoint(n));
}
function clean(text) {
  return decode(text)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
export function parse(xml, i) {
  return xml
    .split("<item>", 17)
    .slice(1)
    .map((s) => {
      let field = (k) =>
        clean((s.split("<" + k + ">")[1] || "").split("</" + k + ">")[0]);
      let desc = field("description").split("Continue reading")[0];
      return {
        title: field("title").slice(0, 250),
        url: field("link"),
        date: Date.parse(field("pubDate")),
        summary: desc.length > 220 ? desc.slice(0, 217) + "…" : desc,
        source:
          i < 10 ? "The Guardian" : i < 13 ? "BBC News" : publishers[i - 13],
      };
    })
    .filter(
      (a) =>
        a.title &&
        a.date &&
        /^https:\/\/(www\.(theguardian\.com|bbc\.(co\.uk|com)|abc\.net\.au|theage\.com\.au|smh\.com\.au|wired\.com|macrumors\.com|slashfilm\.com|teslarati\.com)|arstechnica\.com|techcrunch\.com|9to5mac\.com|psgtalk\.com|variety\.com|thedriven\.io)\//.test(
          a.url,
        ),
    );
}
async function load(i, small) {
  const options = () => ({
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
  let r = await fetch(feeds[i], options());
  if (r.status === 302 || r.status === 301) {
    let dest = new URL(r.headers.get("Location"), feeds[i]);
    if (
      dest.origin !== new URL(feeds[i]).origin ||
      !dest.pathname.endsWith("/rss")
    )
      throw Error();
    r = await fetch(dest.href, options());
  }
  if (!r.ok || Number(r.headers.get("content-length")) > 1000000)
    throw Error("upstream " + r.status);
  let xml = await r.text();
  if (xml.length > 1000000) throw Error("upstream " + r.status);
  let items = parse(xml, i);
  if (!items.length) throw Error("empty " + r.status + " " + xml.length);
  return small ? items.slice(0, 5) : items;
}
// Reddit posts through Open RSS, a nonprofit feed service. Its guide asks for an
// honest name, spaced requests and no repeat before the stated expiry.
const openrss = "https://openrss.org/feed/www.reddit.com/r/",
  sorts = { hot: "hot/", new: "new/", top: "top/?t=day" };
const seconds = (text) => Math.min(172800, parseInt(text, 10) || 0);
export function thread(xml) {
  return xml
    .split("<entry>", 41)
    .slice(1)
    .map((s) => {
      const part = (a, b) => (s.split(a)[1] || "").split(b)[0];
      const url = part('<link href="', '"'),
        // The feed wraps the author's HTML once. The last line is a signature.
        html = decode(part('<content type="html">', "</content>")).replace(
          /<p>\s*- \(\/u\/[\s\S]{0,1500}$/,
          "",
        ),
        image = decode((html.match(/<img[^>]*? src="([^"]+)"/) || [])[1] || ""),
        out = decode(
          (html.match(/<a[^>]*? href="(https:\/\/[^"]+)"[^>]*>https?:/) ||
            [])[1] || "",
        );
      const lines = decode(
        html
          .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
          .replace(/\s+/g, " ")
          .replace(/<li>/g, "• ")
          .replace(/<br ?\/?>|<\/(p|li|h\d|blockquote)>/g, "\n")
          .replace(/<[^>]+>/g, ""),
      )
        .split("\n")
        .map((l) => l.trim())
        // A shared link is offered as a button, not repeated as text.
        .filter((l) => l && l !== out);
      const text = lines.join("\n");
      return {
        url,
        title: clean(part("<title>", "</title>")).slice(0, 300),
        by: clean(part("<name>", "</name>")).replace(/^\//, "").slice(0, 40),
        date: Date.parse(part("<published>", "</published>")),
        text: text.length > 2500 ? text.slice(0, 2497) + "…" : text,
        ...(/^https:\/\/(preview|external-preview|i)\.redd\.it\//.test(
          image,
        ) && {
          image,
        }),
        ...(out && !/^https:\/\/\w+\.reddit\.com\//.test(out) && { out }),
      };
    });
}
async function reddit(params) {
  const r = params.get("r") || "",
    sort = params.get("sort") || "hot",
    id = params.get("id"),
    slug = params.get("slug") || "";
  if (
    !/^\w{2,21}$/.test(r) ||
    !Object.hasOwn(sorts, sort) ||
    (id !== null &&
      !(
        /^[a-z0-9]{3,12}$/.test(id) &&
        /^(?:[\w-]|%[0-9a-f]{2}){1,300}$/i.test(slug)
      ))
  )
    return [400, {}];
  let url =
      openrss +
      r +
      "/" +
      (id ? "comments/" + id + "/" + slug + "/" : sorts[sort]),
    res;
  // A name typed in another case is redirected once to the real one.
  for (let hop = 0; hop < 3; hop++) {
    res = await fetch(url, {
      headers: {
        Accept: "application/atom+xml, application/rss+xml, application/xml",
        "User-Agent": "AtomReader/2.0 (personal feed reader)",
      },
      redirect: "manual",
      // Cloudflare keeps each copy for as long as Open RSS says it is current.
      cf: { cacheEverything: true },
      signal: AbortSignal.timeout(12000),
    });
    if (res.status < 301 || res.status > 308) break;
    url = new URL(res.headers.get("Location"), url).href;
    if (!url.startsWith(openrss)) return [502, {}];
  }
  if (res.status === 429 || res.status === 503)
    return [429, { wait: seconds(res.headers.get("Retry-After")) || 900 }];
  if (res.status === 404) return [404, {}];
  if (!res.ok) return [502, {}];
  const xml = await res.text();
  if (xml.length > 1000000) return [502, {}];
  const age = /max-age=(\d+)/.exec(res.headers.get("Cache-Control")),
    wait = Math.max(
      0,
      seconds(age && age[1]) - seconds(res.headers.get("Age")),
    ),
    found = thread(xml).filter((e) => e.date);
  const own =
    /^https:\/\/www\.reddit\.com\/r\/(\w+)\/comments\/(\w+)\/([^/?#"]*)\/([^?#"]*)$/;
  const body = id
    ? {
        comments: found
          .filter((e) => (own.exec(e.url) || [])[3] === "comment" && e.text)
          .slice(0, 30)
          .map(({ by, date, text }) => ({ by, date, text })),
      }
    : {
        posts: found
          .filter((e) => (own.exec(e.url) || [])[4] === "" && e.title)
          .slice(0, 20)
          .map(({ url, ...e }) => {
            const [, r, id, slug] = own.exec(url);
            return { id, slug, r, ...e };
          }),
      };
  return [
    200,
    {
      ...body,
      wait,
      ...(!found.length && xml.includes("<generating>") && { preparing: true }),
    },
  ];
}
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' https://www.tiktok.com https://www.instagram.com https://platform.twitter.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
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
      tag,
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
          ...(tag && { etag: tag }),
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
        return send(
          JSON.stringify(await load(i, params.has("small"))),
          "application/json",
        );
      } catch (e) {
        return send("Feed unavailable", "text/plain", 502);
      }
    }
    if (p === "/reddit") {
      if (!env.NEWS_KEY || req.headers.get("X-Atom-Key") !== env.NEWS_KEY)
        return send("Private", "text/plain", 403);
      const [status, body] = await reddit(params).catch(() => [502, {}]);
      return send(JSON.stringify(body), "application/json", status);
    }
    if (p === "/feeds") {
      if (!env.NEWS_KEY || req.headers.get("X-Atom-Key") !== env.NEWS_KEY)
        return send("Private", "text/plain", 403);
      const ids = (params.get("i") || "").split(",");
      if (
        ids.length > 4 ||
        new Set(ids).size !== ids.length ||
        !ids.every((i) => /^\d{1,2}$/.test(i) && feeds[i])
      )
        return send("Unknown", "text/plain", 400);
      const items = await Promise.all(
        ids.map((i) => load(+i, params.has("small")).catch(() => null)),
      );
      return send(
        JSON.stringify(Object.fromEntries(ids.map((i, n) => [i, items[n]]))),
        "application/json",
      );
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
    if (Object.hasOwn(files, path)) {
      const tag = build && '"' + build + '"',
        same = tag && (req.headers.get("If-None-Match") || "").includes(tag);
      return send(
        same ? null : files[path],
        {
          js: "text/javascript",
          css: "text/css",
          html: "text/html",
          svg: "image/svg+xml",
        }[path.split(".").pop()],
        same ? 304 : 200,
        csp,
        path === "/index.html" ? "no-cache" : "private, max-age=300",
        tag,
      );
    }
    return send("Missing", "text/plain", 404);
  },
};
