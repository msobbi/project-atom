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
      "User-Agent": "AtomReader/1.0 (+https://github.com/msobbi/project-atom)",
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
// A post's HTML becomes plain text, one photo and one article link.
function plain(html) {
  const image = decode((html.match(/<img[^>]*? src="([^"]+)"/) || [])[1] || ""),
    out = decode(
      (html.match(/<a[^>]*? href="(https:\/\/[^"]+)"[^>]*>https?:/) || [])[1] ||
        "",
    ),
    text = decode(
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
      .filter((l) => l && l !== out)
      .join("\n");
  return {
    text: text.length > 2500 ? text.slice(0, 2497) + "…" : text,
    ...(/^https:\/\/(preview|external-preview|i)\.redd\.it\//.test(image) && {
      image,
    }),
    ...(out && !/^https:\/\/\w+\.reddit\.com\//.test(out) && { out }),
  };
}
export function thread(xml) {
  return xml
    .split("<entry>", 41)
    .slice(1)
    .map((s) => {
      const part = (a, b) => (s.split(a)[1] || "").split(b)[0];
      return {
        url: part('<link href="', '"'),
        title: clean(part("<title>", "</title>")).slice(0, 300),
        by: clean(part("<name>", "</name>")).replace(/^\//, "").slice(0, 40),
        date: Date.parse(part("<published>", "</published>")),
        // The feed wraps the author's HTML once. The last line is a signature.
        ...plain(
          decode(part('<content type="html">', "</content>")).replace(
            /<p>\s*- \(\/u\/[\s\S]{0,1500}$/,
            "",
          ),
        ),
      };
    });
}
// Reddit addresses in groups: community, post, title, then any comment.
const own =
  /^https:\/\/www\.reddit\.com\/r\/(\w+)\/comments\/(\w+)\/([^/?#"]*)\/([^?#"]*)$/;
const asPosts = (found) =>
  found
    .filter((e) => (own.exec(e.url) || [])[4] === "" && e.title && e.date)
    .map(({ url, ...e }) => {
      const [, r, id, slug] = own.exec(url);
      return { id, slug, r, ...e };
    });
const asComments = (found, is) =>
  found
    .filter((e) => is(own.exec(e.url) || []) && e.text && e.date)
    .slice(0, 30)
    .map(({ by, date, text }) => ({ by, date, text }));
// Each provider answers [status, body]. They are tried in this order, and one
// that asked for a wait is left alone until it is over.
const providers = [
  { name: "RedListen", ready: (env) => env.REDLISTEN_KEY, load: redlisten },
  { name: "NewsBlur", ready: (env) => env.NEWSBLUR_SESSION, load: newsblur },
  { name: "Open RSS", ready: () => true, load: openRss },
];
async function reddit(params, env) {
  const q = {
    r: params.get("r") || "",
    sort: params.get("sort") || "hot",
    id: params.get("id"),
    slug: params.get("slug") || "",
    feed: params.get("feed"),
  };
  if (
    !/^\w{2,21}$/.test(q.r) ||
    !Object.hasOwn(sorts, q.sort) ||
    (q.feed !== null && !/^\d{1,12}$/.test(q.feed)) ||
    (q.id !== null &&
      !(
        /^[a-z0-9]{3,12}$/.test(q.id) &&
        /^(?:[\w-]|%[0-9a-f]{2}){1,300}$/i.test(q.slug)
      ))
  )
    return [400, {}];
  const waiting = params.getAll("no"),
    holds = {};
  let signedOut,
    stumbled,
    last = [502, {}];
  for (const { name, ready, load } of providers) {
    if (!ready(env) || waiting.includes(name)) continue;
    const [status, body] = await load(q, env).catch(() => [502, {}]);
    if (status === 200)
      return [
        200,
        { ...body, by: name, holds, ...(signedOut && { signedOut }) },
      ];
    if (status === 401) signedOut = true;
    if (status === 429) holds[name] = body.wait;
    // One that only stumbled can be asked again before the other's wait ends.
    else if (status !== 401) stumbled = true;
    last = [status === 401 ? 502 : status, body];
  }
  if (last[0] === 429 && stumbled)
    last[1] = { wait: Math.min(last[1].wait, 900) };
  return [last[0], { ...last[1], holds, ...(signedOut && { signedOut }) }];
}
// Reddit's formatted text can be missing, so the plain kind is tidied instead.
const words = (html, text) =>
  plain(
    html
      ? decode(String(html))
      : decode(String(text || ""))
          .replace(/&#x200B;/gi, "")
          .replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1")
          .replace(/\*\*|^#+ /gm, "")
          .replace(/</g, "&lt;")
          .replace(/\n/g, "<br>"),
  );
// RedListen has Reddit's posts with their votes, in the format of Reddit's own
// API. It is independent and Reddit has not approved it. Its free month is 1,000
// requests, and it stops there without a bill.
export function listed(body) {
  const photos = /^https:\/\/i\.redd\.it\//;
  return (body.data.children || [])
    .filter((c) => c.kind === "t3")
    .map(({ data: d }) => {
      const { source, resolutions = [] } =
          ((d.preview || {}).images || [])[0] || {},
        // Large enough for the car's screen, and no larger.
        size = resolutions.filter((i) => i.width <= 960).pop() || source || {},
        to = d.is_self ? "" : decode(String(d.url || "")),
        photo = photos.test(to) ? to : decode(String(size.url || ""));
      return {
        url: new URL(String(d.permalink), "https://www.reddit.com").href,
        title: decode(String(d.title)).slice(0, 300),
        by: "u/" + clean(String(d.author)).slice(0, 38),
        date: Math.round(d.created_utc * 1000),
        ...words(d.selftext_html, d.selftext),
        ...(/^https:\/\/(external-preview|preview|i)\.redd\.it\//.test(
          photo,
        ) && { image: photo }),
        ...(/^https:\/\/(?!([\w-]+\.)?redd\.?it)/.test(to) && { out: to }),
      };
    });
}
async function redlisten({ r, sort, id }, env) {
  const signal = AbortSignal.timeout(12000);
  const ask = async (path, keep) => {
    const res = await fetch("https://api.redlisten.com/" + path, {
      headers: {
        Authorization: "Bearer " + env.REDLISTEN_KEY,
        "User-Agent": "AtomReader/2.0 (personal feed reader)",
      },
      // Never carry the key to another address.
      redirect: "manual",
      // Shared by every screen that asks for the same list.
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: { "200-299": keep, "400-599": 0 },
      },
      signal,
    });
    if (res.status === 429) {
      const { error = {} } = await res.json().catch(() => ({})),
        now = new Date();
      throw [
        429,
        {
          // The free month is counted in UTC.
          wait: /quota/.test(error.code)
            ? Math.min(
                172800,
                Math.ceil(
                  (Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1) -
                    now) /
                    1000,
                ),
              )
            : seconds(res.headers.get("Retry-After")) || 900,
        },
      ];
    }
    if (!res.ok) throw [res.status === 404 ? 404 : 502, {}];
    return res.json();
  };
  try {
    if (id) {
      const both = await ask(
        "comments/" + id + "?sort=top&limit=40&depth=1",
        1800,
      );
      const comments = both[1].data.children
        .filter(
          ({ kind, data: d }) =>
            kind === "t1" && !d.stickied && d.author !== "[deleted]",
        )
        .map(({ data: d }) => ({
          by: "u/" + clean(String(d.author)).slice(0, 38),
          date: Math.round(d.created_utc * 1000),
          text: words(d.body_html, d.body).text,
        }))
        .filter((c) => c.text && c.date)
        .slice(0, 30);
      return [200, { comments, wait: 1800 }];
    }
    const wait = sort === "new" ? 3600 : 10800,
      list = async (path) =>
        asPosts(listed(await ask("r/" + r + "/" + path + "limit=25", wait)));
    let posts = await list(sort === "top" ? "top?t=day&" : sort + "?");
    // A quiet community adds the week's best under today's.
    if (posts.length < 10 && sort === "top")
      posts = posts
        .concat(
          (await list("top?t=week&").catch(() => [])).filter(
            (p) => !posts.some((q) => q.id === p.id),
          ),
        )
        .slice(0, 20);
    return [200, { posts, wait }];
  } catch (e) {
    if (Array.isArray(e)) return e;
    throw e;
  }
}
// NewsBlur follows each community for one signed-in reader, whose session is a
// Worker secret. Its API asks to be credited and not hammered.
async function newsblur({ r, sort, id, slug, feed }, env) {
  const signal = AbortSignal.timeout(12000);
  const ask = async (path, form) => {
    const res = await fetch("https://www.newsblur.com/reader/" + path, {
      ...(form && { method: "POST", body: String(new URLSearchParams(form)) }),
      headers: {
        Cookie: "newsblur_sessionid=" + env.NEWSBLUR_SESSION,
        "User-Agent": "AtomReader/2.0 (personal feed reader)",
        ...(form && { "Content-Type": "application/x-www-form-urlencoded" }),
      },
      // Never carry the session to another address.
      redirect: "manual",
      signal,
    });
    if (res.status === 429 || res.status === 503)
      throw [429, { wait: seconds(res.headers.get("Retry-After")) || 900 }];
    if (res.status === 403) throw [401, {}];
    if (!res.ok) throw [502, {}];
    const body = await res.json();
    if (body.authenticated === false) throw [401, {}];
    return body;
  };
  const stories = async (n, limit) =>
    (
      (await ask("feed/" + n + "?read_filter=all&limit=" + limit)).stories || []
    ).map((s) => ({
      url: String(s.story_permalink),
      title: decode(String(s.story_title)).slice(0, 300),
      by: "u/" + clean(String(s.story_authors)).slice(0, 38),
      date: Number(s.story_timestamp) * 1000,
      ...plain(
        String(s.story_content || "")
          .replace(/<p>Posted by <a [\s\S]{0,900}$/, "")
          .replace(/<p><a [^>]*>\[context\]<\/a><\/p>\s*$/, ""),
      ),
    }));
  const base = "https://www.reddit.com/r/" + r;
  try {
    if (id) {
      const url = base + "/comments/" + id + "/" + slug + "/",
        { feed: added } = await ask("add_url", { url });
      // A thread is followed only while it is read, to keep the account tidy.
      if (!added || !String(added.feed_address).includes("/comments/" + id))
        return [502, {}];
      try {
        const comments = asComments(
          await stories(added.id, 40),
          (m) => m[2] === id && m[4],
        );
        return comments.length ? [200, { comments, wait: 43200 }] : [502, {}];
      } finally {
        await ask("delete_feed", { feed_id: added.id }).catch(() => {});
      }
    }
    if (!feed) {
      const { feeds = {} } = await ask(
          "feeds?include_favicons=false&update_counts=false",
        ),
        same = new RegExp("reddit\\.com/r/" + r + "/?(\\.rss)?$", "i"),
        found = Object.values(feeds).find((f) => same.test(f.feed_address));
      feed = (found || (await ask("add_url", { url: base })).feed || {}).id;
      if (!feed) return [404, {}];
    }
    let posts = asPosts(await stories(feed, 60)).filter(
      (p) => p.r.toLowerCase() === r.toLowerCase(),
    );
    // There are no votes here. Today's posts lead, and those with a photo or a
    // story lead them, as they usually have the most votes on Reddit.
    const pick = (p) =>
      p.date > Date.now() - 864e5 ? (p.image || p.out ? 2 : 1) : 0;
    if (sort !== "new")
      posts.sort((a, b) => pick(b) - pick(a) || b.date - a.date);
    posts = posts.slice(0, 20);
    // NewsBlur looks at Reddit about once an hour, and only at the newest posts.
    return posts.length
      ? [200, { posts, wait: 1800, feed: Number(feed), newest: true }]
      : [502, {}];
  } catch (e) {
    if (Array.isArray(e)) return e;
    throw e;
  }
}
// Every Open RSS request passes here. The reader's own free token is added on the
// way out, only for addresses under base, and never appears in an answer.
async function rss(url, base, token) {
  let res;
  // A name typed in another case is redirected once to the real one.
  for (let hop = 0; hop < 3; hop++) {
    res = await fetch(
      url +
        (token
          ? (url.includes("?") ? "&" : "?") +
            "token=" +
            encodeURIComponent(token)
          : ""),
      {
        headers: {
          Accept: "application/atom+xml, application/rss+xml, application/xml",
          "User-Agent": "AtomReader/2.0 (personal feed reader)",
        },
        redirect: "manual",
        // Cloudflare keeps each copy for as long as Open RSS says it is current.
        cf: { cacheEverything: true },
        signal: AbortSignal.timeout(12000),
      },
    );
    if (res.status < 301 || res.status > 308) break;
    const next = new URL(res.headers.get("Location"), url);
    if (token) next.searchParams.delete("token");
    url = next.href;
    if (!url.startsWith(base)) return [502, {}];
  }
  const later = res.headers.get("Retry-After");
  // Its page asking for a token, not a request to wait.
  if (
    res.status === 503 &&
    !later &&
    (await res.text()).includes('action="/feed/token"')
  )
    return [424, {}];
  if (res.status === 429 || res.status === 503)
    return [429, { wait: seconds(later) || 900 }];
  if (res.status === 404) return [404, {}];
  if (!res.ok) return [502, {}];
  const xml = await res.text();
  if (xml.length > 1000000) return [502, {}];
  const age = /max-age=(\d+)/.exec(res.headers.get("Cache-Control"));
  return [
    200,
    {
      xml,
      wait: Math.max(
        0,
        seconds(age && age[1]) - seconds(res.headers.get("Age")),
      ),
    },
  ];
}
async function openRss({ r, sort, id, slug }, env) {
  const [status, body] = await rss(
    openrss +
      r +
      "/" +
      (id ? "comments/" + id + "/" + slug + "/" : sorts[sort]),
    openrss,
    env.OPENRSS_TOKEN,
  );
  if (status !== 200) return [status, body];
  const { xml, wait } = body,
    found = thread(xml);
  return [
    200,
    {
      ...(id
        ? { comments: asComments(found, (m) => m[3] === "comment") }
        : { posts: asPosts(found).slice(0, 20) }),
      wait,
      ...(!found.length && xml.includes("<generating>") && { preparing: true }),
    },
  ];
}
// Public X posts from up to ten accounts in one search, through Weir, an
// independent service that X has not approved. Only its free monthly credits are
// spent: 200 to start with, then an even share of the rest for each day. An
// account that holds anything bought is left alone, so no bill can start here.
async function weirPosts(params, env) {
  const names = params.get("from").split(","),
    since = params.get("since"),
    now = Date.now();
  if (
    names.length > 10 ||
    !names.every((n) => /^\w{1,15}$/.test(n)) ||
    (since !== null && !/^(0|\d{12,13})$/.test(since))
  )
    return [400, {}];
  // Why Weir cannot be used: 2 is no key, 3 is a key it refuses.
  if (!env.WEIR_KEY) return [424, { why: 2 }];
  const signal = AbortSignal.timeout(20000),
    // Free credits are shared out by UTC day, as Weir counts them.
    spent = [402, { wait: Math.ceil((dayMs - (now % dayMs)) / 1000) }];
  const ask = async (path, body, tries = 0) => {
    const r = await fetch("https://api.weirapp.io/v1/" + path, {
      ...(body && { method: "POST", body: JSON.stringify(body) }),
      headers: {
        Authorization: "Bearer " + env.WEIR_KEY,
        "User-Agent": "AtomReader/2.0 (personal feed reader)",
        ...(body && { "Content-Type": "application/json" }),
      },
      // Never carry the key to another address.
      redirect: "manual",
      signal,
    });
    if (r.status === 429 || r.status === 503) {
      const wait = seconds(r.headers.get("Retry-After")) || 5;
      // Free accounts are often asked to wait a moment while others go first.
      if (wait > 2 || tries > 1) throw [429, { wait }];
      await new Promise((done) => setTimeout(done, wait * 1000));
      return ask(path, body, tries + 1);
    }
    if (r.status === 401 || r.status === 403) throw [424, { why: 3 }];
    if (r.status === 402) throw spent;
    if (!r.ok) throw [502, {}];
    return r;
  };
  try {
    const { available, tier, freeGrant } = (await (await ask("usage")).json())
      .data;
    if (!freeGrant || tier !== "free") return spent;
    const { granted, remaining } = freeGrant,
      resets = Date.parse(freeGrant.resetsAt),
      days = new Date(resets - 1).getUTCDate(),
      today = days - Math.floor((resets - now) / dayMs),
      used = granted - remaining,
      share = 200 + Math.ceil(((granted - 200) * today) / days),
      left = Math.min(available, remaining, share - used),
      use = (used) => ({
        text:
          "Weir credits this month: " +
          used.toLocaleString("en-AU") +
          " of " +
          granted.toLocaleString("en-AU"),
        resets,
      });
    // A search costs one credit, and one more for each post.
    const limit = Math.min(20, 5 + 5 * names.length, left - 1);
    if (limit < 1) return [402, { ...spent[1], use: use(used) }];
    const r = await ask("x/search", {
        fromUsers: names,
        ...(!params.has("replies") && { onlyOriginal: true }),
        sort: "latest",
        limit,
        // A minute's overlap misses nothing. Older than two days is not news.
        ...(+since && {
          since: new Date(Math.max(since - 6e4, now - 2 * dayMs)).toISOString(),
        }),
      }),
      { data, meta } = await r.json();
    const posts = data.map(weirPost).filter(Boolean),
      found = Object.fromEntries(
        names.map((n) => {
          const is = (by) => String(by).toLowerCase() === n.toLowerCase(),
            { author } = data.find((p) => is(p.author.username)) || {};
          return [
            n,
            {
              posts: posts.filter((p) => is(p.by)),
              ...(author && { name: String(author.name).slice(0, 60) }),
            },
          ];
        }),
      );
    // A busy account may have left no room for the others. They are left out of
    // the answer, so Atom asks for them again.
    if (meta.nextCursor && data.length > limit * 0.7 && posts.length)
      for (const n of names) if (!found[n].posts.length) delete found[n];
    return [
      200,
      {
        found,
        at: now,
        use: use(
          used +
            (Number(r.headers.get("x-credits-charged")) || data.length + 1),
        ),
      },
    ];
  } catch (e) {
    if (Array.isArray(e)) return e;
    throw e;
  }
}
const length = (ms) => {
  const s = Math.round((ms || 0) / 1000);
  return s
    ? "Video · " + Math.floor(s / 60) + ":" + String(s % 60).padStart(2, 0)
    : "Video";
};
// X's short links stand for its own media, a quoted post, or a link that Weir
// gives in full. None of them belongs in the words.
function weirPost(p) {
  const words = (q) =>
      String(q.text)
        .replace(/[^\S\n]*https:\/\/t\.co\/\w+/g, "")
        .trim(),
    // Only X's own picture addresses, without the size that came with them.
    pic = (url) =>
      (/^https:\/\/pbs\.twimg\.com\/[\w/-]+\.(?:jpg|png)(?=\?|$)/.exec(url) ||
        [])[0],
    media = p.media || [],
    images = media
      .filter((m) => m.type === "photo")
      .concat(media)
      // A video is shown by its still picture until someone plays it.
      .map((m) => pic(m.type === "photo" ? m.url : m.previewImageUrl))
      .filter((url, i, all) => url && all.indexOf(url) === i),
    film = media.find((m) => m.type !== "photo"),
    out = ((p.entities || {}).urls || []).find((u) =>
      /^https:\/\/(?!(\w+\.)?(x|twitter)\.com\/)[^\s"<>]+$/.test(u),
    ),
    by = p.author.username,
    quote = p.quotedPost,
    date = Date.parse(p.createdAt),
    text = words(p).slice(0, 4000);
  return (
    /^\d{1,22}$/.test(p.id) &&
    /^\w{1,15}$/.test(by) &&
    date &&
    !p.retweetedPost && {
      id: p.id,
      by,
      date,
      text,
      ...(images.length && { images: images.slice(0, 4) }),
      ...(film && { video: length(film.durationMs) }),
      ...(quote && {
        quote: {
          by: String(quote.author.username),
          text: words(quote).slice(0, 1000),
        },
      }),
      ...(out && { out }),
      ...(p.inReplyToId && { reply: true }),
    }
  );
}
// Public posts from one X account, through Open RSS. X itself is never asked.
const xBase = "https://openrss.org/feed/x.com/";
async function xPosts(params, env) {
  const name = params.get("u") || "";
  if (!/^\w{1,15}$/.test(name)) return [400, {}];
  // Open RSS turns a hosted reader away without one, so do not trouble it.
  if (!env.OPENRSS_TOKEN) return [424, { setup: true }];
  const [status, body] = await rss(xBase + name, xBase, env.OPENRSS_TOKEN);
  if (status !== 200) return [status, body];
  const { xml, wait } = body,
    [head, ...items] = xml.split("<item>", 41),
    raw = (s, k) =>
      ((s.split("<" + k + ">")[1] || "").split("</" + k + ">")[0] || "")
        .replace(/^\s*<!\[CDATA\[/, "")
        .replace(/\]\]>\s*$/, "");
  const posts = items
    .map((s) => {
      const html = raw(s, "description"),
        [, by, id] =
          /^https:\/\/x\.com\/(\w{1,15})\/status\/(\d{1,22})$/.exec(
            raw(s, "link"),
          ) || [],
        images = [
          ...html.matchAll(
            /<img src="(https:\/\/pbs\.twimg\.com\/[\w/-]+\.(?:jpg|png))"/g,
          ),
        ].map((m) => m[1]),
        whole = decode(
          html
            .replace(/<(script|style)[\s\S]*?<\/\1>/g, "")
            .replace(/\s+/g, " ")
            .replace(/ ?<br ?\/?> ?/g, "\n")
            .replace(/<[^>]+>/g, ""),
        )
          .replace(/\n{3,}/g, "\n\n")
          .trim(),
        // X ends a post with a short link to its own photo, video or quote.
        text = whole.replace(/\s*https:\/\/t\.co\/\w+$/, "");
      return {
        id,
        by,
        date: Date.parse(raw(s, "pubDate")),
        text: text.slice(0, 4000),
        ...(images.length && { images: images.slice(0, 4) }),
        ...(!images.length && text !== whole && { more: true }),
        ...(text.startsWith("@") && { reply: true }),
      };
    })
    .filter((p) => p.id && p.date && (p.text || p.images || p.more));
  return [
    200,
    {
      posts: posts.slice(0, 20),
      wait,
      name: clean(raw(head, "title"))
        .replace(/ \(@\w+\)$/, "")
        .slice(0, 60),
      bio: clean(raw(head, "description")).slice(0, 300),
      ...(!posts.length && xml.includes("<generating>") && { preparing: true }),
    },
  ];
}
// Scores from SportScore's documented free API. Its terms ask for a named
// program, a visible credit and caching, and forbid passing the raw data on,
// so this needs the access code and returns only what the screen draws.
const place = /^\/\w+\/match\/([\w-]+)\/(?:(\w+)\/)?$/,
  two = (h, a) => h + "–" + a,
  dayMs = 864e5;
function game(m) {
  const [, slug, id] = place.exec(m.url) || [],
    text = m.home_score_text != null || m.away_score_text != null,
    played = m.status !== "upcoming" && m.home_score != null;
  return {
    ...(id ? { id } : { slug }),
    h: m.home,
    a: m.away,
    hk: m.home_slug,
    ak: m.away_slug,
    ...(played && {
      hs: String(text ? m.home_score_text || "–" : m.home_score),
      as: String(text ? m.away_score_text || "–" : m.away_score),
    }),
    ...(m.home_shootout_score != null && {
      pens: two(m.home_shootout_score, m.away_shootout_score),
    }),
    s: m.status,
    t: m.status_text,
    ...(m.live_minute && { min: String(m.live_minute) }),
    ...(m.result_text && { r: m.result_text }),
    at: Date.parse(m.time),
    c: m.competition_slug,
    cn: m.competition,
  };
}
function centre(m) {
  const eleven = (side) => ({
    f: m.lineups[side + "_formation"] || "",
    ...Object.fromEntries(
      ["xi", "subs"].map((k) => [
        k,
        (m.lineups[side + "_" + k] || []).map((p) => ({
          n: p.name,
          no: p.number,
          ...(k === "xi" && { p: p.position }),
          ...(p.captain && { c: true }),
        })),
      ]),
    ),
  });
  return {
    ...game(m),
    round: m.round || "",
    venue: [m.venue, m.venue_city].filter(Boolean).join(", "),
    referee: m.referee || "",
    ht:
      m.status !== "upcoming" && m.home_ht_score != null
        ? two(m.home_ht_score, m.away_ht_score)
        : "",
    events: (m.incidents || []).map((e) => ({
      m: e.time,
      k: e.type,
      side: e.side,
      ...(e.is_sub
        ? { in: e.player_in, out: e.player_out }
        : { n: e.player || "" }),
      ...(e.is_goal && { sc: two(e.home_score, e.away_score) }),
    })),
    stats: (m.stats || []).map((s) => ({
      l: s.label,
      h: s.home + (s.suffix || ""),
      a: s.away + (s.suffix || ""),
      p: Math.round(s.home_pct),
    })),
    ...((m.periods || []).length && {
      periods: m.periods.map((p) => ({ l: p.label, h: p.home, a: p.away })),
    }),
    lineups: m.lineups && {
      h: eleven("home"),
      a: eleven("away"),
      sure: !!m.lineups.confirmed,
    },
  };
}
async function sportscore(path, params, keep) {
  const r = await fetch(
    "https://sportscore.com/api/v1/" +
      path +
      "/?" +
      new URLSearchParams({ ...params, src: "atom" }),
    {
      headers: { "User-Agent": "AtomReader/2.0 (personal feed reader)" },
      redirect: "manual",
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: { "200-299": keep, "400-599": 0 },
      },
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!r.ok) throw r;
  return r.json();
}
async function sports(params, env) {
  const get = (k) => params.get(k) || "",
    sport = get("sport") || "football",
    slug = (s) => /^[\w-]{1,90}$/.test(s),
    bad = [400, {}];
  if (!["football", "basketball", "cricket", "tennis"].includes(sport))
    return bad;
  const ask = (path, more, keep) =>
    sportscore(path, { sport, ...more }, keep).catch((r) => {
      if (r.status === 429)
        throw {
          wait: Math.min(
            86400,
            Math.max(900, +r.headers.get("retry-after") || 0),
          ),
        };
      throw r;
    });
  if (params.has("live")) {
    const d = await (sport === "football"
      ? ask("football/live", {}, 30)
      : ask("fixtures", { status: "live", limit: 200 }, 30));
    return [200, { matches: d.matches.map(game) }];
  }
  if (params.has("day")) {
    const from = +get("from"),
      to = +get("to"),
      names = get("day").split(",");
    if (
      !Number.isInteger(from) ||
      !Number.isInteger(to) ||
      to <= from ||
      to - from > 1.1 * dayMs ||
      names.length > 20 ||
      !names.every(slug)
    )
      return bad;
    // A day in Australia touches two UTC dates.
    const dates = [from, to - 1]
      .map((t) => new Date(t).toISOString().slice(0, 10))
      .filter((d, i, all) => all.indexOf(d) === i);
    const today = new Date().toISOString().slice(0, 10),
      failed = new Set(),
      found = new Map();
    let wait;
    // Three at a time: SportScore allows about fifteen requests a second.
    const jobs = names.flatMap((n) => dates.map((date) => [n, date]));
    async function next() {
      for (let job; (job = jobs.shift());) {
        const [n, date] = job;
        if (wait) {
          failed.add(n);
          continue;
        }
        try {
          const d = await ask(
            "fixtures",
            { date, limit: 200, ...(n !== "popular" && { competition: n }) },
            date === today ? 60 : 1800,
          );
          for (const m of d.matches) {
            const g = game(m);
            if (
              g.at >= from &&
              g.at < to &&
              (n !== "popular" || m.competition_popular)
            )
              found.set(g.id || g.slug + g.at, g);
          }
        } catch (e) {
          failed.add(n);
          wait = wait || e.wait;
        }
      }
    }
    await Promise.all([next(), next(), next()]);
    if (failed.size === names.length) return wait ? [429, { wait }] : [502, {}];
    return [
      200,
      {
        matches: [...found.values()].sort((a, b) => a.at - b.at),
        ...(failed.size && { failed: [...failed] }),
        ...(wait && { wait }),
      },
    ];
  }
  const one = ["match", "table", "scorers", "team"].find((k) => params.has(k)),
    name = get(one);
  if (one) {
    if (!slug(name)) return bad;
    if (one === "match") {
      const d = await ask(
        "match",
        { [sport === "football" ? "id" : "slug"]: name },
        30,
      );
      return [200, centre(d.match)];
    }
    if (one === "table") {
      const d = await ask("standings", { slug: name }, 300);
      return [
        200,
        {
          name: d.competition,
          groups: (d.tables || []).map((g) => ({
            g: g.group || "",
            rows: g.rows.map((r) => ({
              n: r.pos,
              t: r.team,
              k: r.team_slug,
              p: r.p,
              w: r.w,
              d: r.d,
              l: r.l,
              gd: r.gd,
              pts: r.pts,
              f: r.form || "",
              z: r.promo_name || "",
              ...(r.win_pct && { pct: r.win_pct, gb: r.games_back }),
            })),
          })),
        },
      ];
    }
    if (one === "scorers") {
      const stat = get("stat") || "goals";
      if (!["goals", "assists"].includes(stat)) return bad;
      const d = await ask("topscorers", { slug: name, stat, limit: 20 }, 3600);
      return [
        200,
        {
          list: (d.scorers || []).map((p) => ({
            n: p.player,
            t: p.team,
            v: p[stat],
            p: p.matches,
          })),
        },
      ];
    }
    const d = await ask("team", { slug: name, limit: 12 }, 300);
    return [
      200,
      {
        name: d.team.name,
        country: d.team.country || "",
        matches: d.matches.map(game),
        squad: (d.squad || []).map((p) => ({ n: p.name, p: p.position })),
      },
    ];
  }
  if (params.has("h2h")) {
    const [team1, team2, more] = get("h2h").split(",");
    if (!slug(team1) || !slug(team2 || "") || more !== undefined) return bad;
    const d = await ask("h2h", { team1, team2, limit: 10 }, 3600);
    return [
      200,
      {
        one: d.summary.team1_wins,
        two: d.summary.team2_wins,
        draws: d.summary.draws,
        matches: d.matches.map(game),
      },
    ];
  }
  const q = get("find").trim();
  if (q.length < 2 || q.length > 60) return bad;
  const d = await ask("search", { q }, 86400);
  return [
    200,
    { teams: (d.teams || []).map((t) => ({ n: t.name, k: t.slug })) },
  ];
}
const csp =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; frame-src 'self' https://www.tiktok.com https://platform.twitter.com; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'";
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
      const [status, body] = await reddit(params, env).catch(() => [502, {}]);
      return send(JSON.stringify(body), "application/json", status);
    }
    if (p === "/x") {
      if (!env.NEWS_KEY || req.headers.get("X-Atom-Key") !== env.NEWS_KEY)
        return send("Private", "text/plain", 403);
      const read = params.has("from") ? weirPosts : xPosts,
        [status, body] = await read(params, env).catch(() => [502, {}]);
      return send(JSON.stringify(body), "application/json", status);
    }
    // Your own likes, from TikTok's data export. See tiktok.mjs.
    if (p === "/likes") {
      if (!env.NEWS_KEY || req.headers.get("X-Atom-Key") !== env.NEWS_KEY)
        return send("Private", "text/plain", 403);
      const ids = ((env.TIKTOK_LIKES || "").match(/[0-9a-z]{13}/g) || []).map(
        (s) =>
          String(
            [...s].reduce((n, c) => n * 36n + BigInt(parseInt(c, 36)), 0n),
          ),
      );
      return send(JSON.stringify({ ids }), "application/json");
    }
    // Public scores, with nothing of the reader's own, so no code is needed.
    if (p === "/sports") {
      const [status, body] = await sports(params, env).catch((e) =>
        e.wait ? [429, { wait: e.wait }] : [e.status === 404 ? 404 : 502, {}],
      );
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
