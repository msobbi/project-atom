// Run on your own computer: node xfeeds.mjs [folder for samples]
// Checks whether Open RSS returns recent X posts with your free token.
// The token is typed hidden, sent only to openrss.org, and never shown or saved.
import { createInterface } from "node:readline/promises";
import { writeFileSync } from "node:fs";
import { Writable } from "node:stream";
import { pathToFileURL } from "node:url";
const home = "https://openrss.org/";
// Turns whatever the email gave into a way to ask for any feed. Answers null
// when it is the token alone and the words that go before it are still needed.
export function recipe(pasted, lead = "") {
  let text = pasted.trim(),
    before = "feed/",
    query = "",
    headers = {};
  if (!text) throw Error("Nothing was pasted.");
  if (/^openrss\.org\//i.test(text)) text = "https://" + text;
  if (/^https?:/i.test(text)) {
    const u = new URL(text);
    if (u.origin + "/" !== home)
      throw Error("That address is not on https://openrss.org.");
    const parts = u.pathname.split("/").filter(Boolean),
      site = parts.findIndex((p) => p.includes(".")),
      first = site < 0 ? parts : parts.slice(0, site);
    if (first.length) before = first.join("/") + "/";
    query = u.search;
    if (u.username)
      headers.Authorization =
        "Basic " + btoa(decodeURIComponent(u.username + ":" + u.password));
    if (!query && !u.username && !first.some((p) => p !== "feed"))
      throw Error("That address has no token in it.");
  } else {
    if (lead) text = lead.trim() + (/:$/.test(lead.trim()) ? " " : "") + text;
    const header = /^([A-Za-z][\w-]*):\s*(\S.*)$/.exec(text),
      pair = /^[?&]?([\w-]+=[^\s&]+)$/.exec(text);
    if (header) headers[header[1]] = header[2];
    else if (pair) query = "?" + pair[1];
    else if (lead) throw Error("Those words were not understood.");
    else return null;
  }
  const secrets = [
    ...new URLSearchParams(query).values(),
    ...Object.values(headers).flatMap((h) => [h, h.split(" ").pop()]),
    ...before.split("/"),
  ].filter((s) => s.length > 5);
  return {
    ask: (site) => ({
      url: home + before + site + query,
      ...(Object.keys(headers).length && { headers }),
    }),
    hide: (s) =>
      secrets.reduce(
        (all, one) =>
          all
            .replaceAll(one, "HIDDEN")
            .replaceAll(encodeURIComponent(one), "HIDDEN"),
        s,
      ),
  };
}
// Everything worth trying from one paste, which can be the whole email. What
// the email itself shows comes first, then the token on its own.
export function guesses(text) {
  const found = [],
    trim = (s) => s.replace(/[.,;:!)>\]"'”’]+$/, ""),
    add = (part, lead) => {
      try {
        const made = recipe(part, lead),
          key = made && JSON.stringify(made.ask("x.com/a"));
        if (made && !found.some((f) => f.key === key))
          found.push({ key, made });
      } catch {}
    },
    links = (text.match(/\S+/g) || []).filter((w) =>
      /:\/\/|openrss\.org\//.test(w),
    ),
    rest = links.reduce((s, w) => s.replace(w, " "), text);
  for (const w of links) {
    const at = w.search(/(https:\/\/)?(\S+@)?openrss\.org\//);
    // Only feed addresses. Not account or unsubscribe links.
    if (at >= 0 && /openrss\.org\/(\S+\/)?[\w-]+\.[a-z]/.test(w))
      add(trim(w.slice(at)));
  }
  for (const m of rest.matchAll(/[?&]?[\w-]+=[\w.~-]{12,}/g)) add(trim(m[0]));
  for (const m of rest.matchAll(
    /(Authorization|X-[\w-]+):[ \t]*((Bearer|Token|Basic) )?[\w.~+/=-]{12,}/gi,
  ))
    add(m[0]);
  const [token] = (rest.match(/(?<![\w=])[\w-]{16,}/g) || [])
    .filter((w) => /\d/.test(w))
    .sort((a, b) => b.length - a.length);
  // Open RSS's email says to add this to the end of a feed's address.
  if (token) add(token, "?token=");
  return found.slice(0, 5).map((f) => f.made);
}
// Tries each one on an account that Open RSS keeps behind the token.
export async function find(ways, name, options = {}) {
  for (const way of ways) {
    const { lines } = await check(way, [name], { ...options, say: 0, keep: 0 });
    if (/ posts, newest /.test(lines[0])) return way;
  }
  return null;
}
const words = (s) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/<[^>]+>/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&(#39|#x27|apos);/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
export function read(xml) {
  return xml
    .split(/<(?:entry|item)[\s>]/)
    .slice(1)
    .map((s) => {
      const field = (names) =>
        (new RegExp("<(" + names + ")[^>]*>([\\s\\S]*?)</\\1>").exec(s) ||
          [])[2] || "";
      return {
        title: words(field("title")),
        date: Date.parse(words(field("published|pubDate|updated"))),
      };
    })
    .filter((p) => p.date)
    .sort((a, b) => b.date - a.date);
}
const age = (ms) => {
  const hours = Math.max(0, Math.round(ms / 36e5)),
    [n, unit] = hours < 48 ? [hours, "hour"] : [Math.round(hours / 24), "day"];
  return n + " " + unit + (n === 1 ? "" : "s") + " old";
};
export async function check(
  { ask, hide },
  names,
  { now = Date.now(), pause = 3000, fetch = globalThis.fetch, say, keep } = {},
) {
  const lines = [],
    wait = () => new Promise((done) => setTimeout(done, pause));
  let recent = 0;
  const tell = (line) => {
    lines.push(hide(line));
    if (say) say(hide(line));
  };
  for (const name of names) {
    let { url, headers } = ask("x.com/" + name),
      res,
      xml = "",
      posts = [];
    try {
      // A new feed can take a few tries while Open RSS builds it.
      for (let turn = 0; turn < 4; turn++) {
        res = await fetch(url, {
          headers: {
            Accept:
              "application/atom+xml, application/rss+xml, application/xml",
            "User-Agent": "AtomReader/2.0 (personal feed reader)",
            ...headers,
          },
          redirect: "manual",
          signal: AbortSignal.timeout(20000),
        });
        if (res.status > 300 && res.status < 309) {
          const next = new URL(res.headers.get("Location") || "", url);
          if (next.origin + "/" !== home) break;
          url = next.href;
          await wait();
          continue;
        }
        xml = await res.text();
        posts = res.ok ? read(xml) : [];
        if (posts.length || !xml.includes("<generating>")) break;
        await wait();
      }
    } catch {
      tell("@" + name + ": no answer from Open RSS");
      continue;
    }
    if (res.ok && keep) keep(name, hide(xml));
    if (!posts.length) {
      tell("@" + name + ": no posts (Open RSS answered " + res.status + ")");
      // Refused or asked to wait. Do not keep asking.
      if ([401, 403, 429, 503].includes(res.status)) break;
      await wait();
      continue;
    }
    if (now - posts[0].date < 3 * 864e5) recent++;
    tell(
      "@" +
        name +
        ": " +
        posts.length +
        " posts, newest " +
        age(now - posts[0].date) +
        ". “" +
        posts[0].title.slice(0, 90) +
        "”",
    );
    await wait();
  }
  return { recent, lines };
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  // Nothing that is typed or pasted here is ever shown.
  const rl = createInterface({
    input: process.stdin,
    output: new Writable({ write: (text, _, done) => done() }),
    terminal: true,
  });
  console.log(
    "Paste your token, or the whole Open RSS email. It stays hidden.",
  );
  console.log("Then press Return.");
  // An email has many lines. Take them all, so none reach the shell afterwards.
  const pasted = await new Promise((done) => {
    const lines = [];
    let timer;
    rl.on("line", (line) => {
      lines.push(line);
      clearTimeout(timer);
      if (lines.join("").trim())
        timer = setTimeout(() => done(lines.join("\n")), 800);
    });
    rl.on("SIGINT", () => process.exit(1));
    rl.on("close", () => done(lines.join("\n")));
  });
  rl.close();
  const ways = guesses(pasted),
    folder = process.argv[2],
    names = [
      "PSG_English",
      "FabrizioRomano",
      "markgurman",
      "Tesla",
      "RockstarGames",
    ];
  if (!ways.length) {
    console.log("No token was found in that. Nothing was sent.");
    process.exit(1);
  }
  console.log("Got it. Trying your token with Open RSS…");
  const way = await find(ways, names[0]);
  if (!way) {
    console.log("Open RSS did not accept that token.");
    process.exit(1);
  }
  console.log("Token accepted. Checking " + names.length + " accounts…");
  const { recent } = await check(way, names, {
    say: console.log,
    keep:
      folder && ((n, xml) => writeFileSync(folder + "/x-" + n + ".xml", xml)),
  });
  console.log(
    recent
      ? "Working: " +
          recent +
          " of " +
          names.length +
          " have posts from the last 3 days."
      : "No recent posts came back.",
  );
  const { url, headers } = way.ask("x.com/name");
  console.log(
    "How it is sent: " +
      way.hide(url) +
      (headers ? " with the header " + Object.keys(headers)[0] : ""),
  );
}
