import {
  $,
  main,
  apps,
  names,
  get,
  save,
  route,
  btn,
  page,
  link,
  esc,
  mode,
} from "./atom.js";
import { item } from "./library.js";
import * as list from "./list.js";
import { feed, picks, load, topics, interests, taste } from "./feed.js";
// First-run channels. Public playlists and creators, never presented as For You.
const starters = {
  tiktok:
    "@biteswithlily @carterpcs @sarg_poutoa @1hourlunchbreak @selenaeats2much @meimuks @zach.eatss @nickandhelmi @melbfoodieee @keith_lee125 @tommywinkler @sydneyfoodboy @kingschratz @sarah.slurps".split(
      " ",
    ),
  reddit: ["r/soccer", "r/apple", "r/psg", "r/movies", "r/TeslaAustralia"],
};
// Sports and Reddit each open on their own file.
function reader() {
  let stop,
    gone = false;
  const library = () => open(true);
  const title = apps[names.indexOf(route)];
  main.innerHTML = page(title) + '<p role="status">Loading…</p>';
  import("/" + route + ".js")
    .catch(() => 0)
    .then((m) => {
      if (gone) return;
      // Without the reader, saved communities and links still open.
      stop = m
        ? m.open(
            { $, main, get, save, mode, btn, link, esc, item, ...list },
            library,
            starters.reddit,
          )
        : route === "reddit"
          ? library()
          : ($("main p").textContent = "Sports could not load. Try again.") &&
            0;
    });
  return () => {
    gone = true;
    if (stop) stop();
  };
}
export function open(library) {
  // Reddit's library is this screen, one tap away.
  if (/sp|dd/.test(route) && !library) return reader();
  const app = route,
    tt = app === "tiktok",
    rd = app === "reddit",
    x = app === "x",
    base = "https://" + (x ? "" : "www.") + app + ".com/",
    key = "list." + app,
    title = apps[names.indexOf(app)];
  const paths = tt
    ? {
        "For You": "foryou",
        "Sign in by phone": "login/qrcode",
        Following: "following",
        Explore: "explore",
      }
    : rd
      ? {
          Home: "",
          Popular: "r/popular/",
          Saved: "user/me/saved/",
          Technology: "r/technology/",
          Australia: "r/australia/",
        }
      : {
          "Home & Following": "home",
          Trending: "explore/tabs/trending",
          Bookmarks: "i/bookmarks",
          Technology: "search?q=technology",
          News: "search?q=news",
        };
  const hint = tt
    ? "Playlist or video link, or @creator"
    : rd
      ? "r/community or thread link"
      : "Post link or @account";
  const suggested = (starters[app] || []).map((raw) => item(app, raw));
  let list = get(key, starters[app] || [])
      .map((raw) => item(app, raw))
      .filter(Boolean),
    index = 0,
    queue = [],
    timer,
    starter,
    shown = -1000,
    frame,
    startY;
  const url = (o) => base + o.path;
  const stream = tt && feed(() => list);
  const playable = (o) => (tt ? picks(o).length : o.player);
  const persist = () =>
    save(
      key,
      list.map((o) => (o.player && /^\d+$/.test(o.label) ? o.id : url(o))),
    );
  main.innerHTML =
    page(title) +
    '<div class="panels"><section><h2>On ' +
    title +
    ' ↗</h2><div class="row">' +
    Object.entries(paths)
      .map(([n, p], i) => link(n + " ↗", base + p, !i))
      .join("") +
    '</div><form class="row" id="search"><input required maxlength="100" aria-label="Search" placeholder="' +
    "Search " +
    title +
    '"><button>Search ↗</button></form><small id="hint">' +
    (tt
      ? "Your real For You opens on TikTok. Sign in there once: scan the code with your phone. "
      : "Sign in on " + title + ". ") +
    "Return with browser Back.</small></section><section><h2>" +
    (tt ? "Atom For You" : rd ? "Communities & threads" : "Accounts & posts") +
    "</h2>" +
    (tt ? '<div id="taste" class="quiet"></div>' : "") +
    '<form class="row" id="add"><input required maxlength="350" aria-label="' +
    hint +
    '" placeholder="' +
    hint +
    '"><button>Save</button></form><p id="msg" role="status"></p><div id="queue"></div></section></div><div id="player"></div>';
  function draw() {
    if (tt)
      $("#taste").innerHTML =
        topics()
          .map((n) => btn(n, "like:" + n, interests().includes(n)))
          .join("") +
        (taste().saves.length ? btn("Saved videos ›", "saved") : "");
    $("#queue").innerHTML =
      list
        .map(
          (o, i) =>
            '<div class="entry">' +
            (playable(o)
              ? btn((tt ? "Play · " : "View · ") + o.label, "play" + i)
              : link(o.label + " ↗", url(o))) +
            btn("Remove", "remove" + i) +
            (o.community
              ? '<div class="row">' +
                link("New ↗", url(o) + "new/") +
                link("Top today ↗", url(o) + "top/?t=day") +
                btn("Search here", "scope" + i) +
                "</div>"
              : rd
                ? link("Classic ↗", "https://old.reddit.com/" + o.path)
                : "") +
            "</div>",
        )
        .join("") +
      (list.length
        ? ""
        : "<small>Saved on this device. " +
          "Add a link or name above." +
          "</small>") +
      (suggested.some((s) => !list.some((o) => o.id === s.id))
        ? '<div class="row">' +
          btn("Add suggested channels", "suggest") +
          "</div>"
        : "");
  }
  draw();
  let scope = "";
  $("#search").onsubmit = (e) => {
    e.preventDefault();
    let q = e.target.elements[0].value.trim();
    if (!q) return;
    location.href =
      base +
      (rd
        ? scope + "search/?" + (scope ? "restrict_sr=on&" : "") + "q="
        : "search?q=") +
      encodeURIComponent(q);
  };
  $("#add").onsubmit = (e) => {
    e.preventDefault();
    const parts = e.target.elements[0].value.split(/[\s,]+/).filter(Boolean);
    if (parts.length > 1) {
      // A pasted list. Good names are kept and the rest are reported.
      const good = [],
        bad = [];
      for (const part of parts) {
        const o = item(app, part);
        if (!o) bad.push(part);
        else if (!good.some((g) => g.id === o.id)) good.push(o);
      }
      const all = good.concat(
        list.filter((o) => !good.some((g) => g.id === o.id)),
      );
      if (all.length > 24) {
        $("#msg").textContent =
          "That makes " +
          all.length +
          ". The limit is 24, so remove some first.";
        return;
      }
      list = all;
      persist();
      $("#msg").textContent = bad.length
        ? "Not recognised: " + bad.join(", ").slice(0, 200)
        : "";
      if (good.length) e.target.reset();
      draw();
      return;
    }
    let v = item(app, e.target.elements[0].value);
    if (!v) {
      $("#msg").textContent =
        "Use a full public link or the format shown above. Short links are unsupported.";
      return;
    }
    if (list.length >= 24 && !list.some((o) => o.id === v.id)) {
      $("#msg").textContent = "Remove an item first. The limit is 24.";
      return;
    }
    list = [v, ...list.filter((o) => o.id !== v.id)];
    // Preserve only canonical paths. Discard tracking and share parameters.
    persist();
    $("#msg").textContent = "";
    e.target.reset();
    draw();
  };
  function clear() {
    clearTimeout(timer);
    clearTimeout(starter);
    if (frame) {
      frame.onload = null;
      frame.remove();
      frame = null;
    }
    document.body.classList.remove("viewing");
  }
  function close() {
    if (tt) return stream.close();
    clear();
    $("#player").innerHTML = "";
  }
  function status(s) {
    if (tt) return stream.status(s);
    if (frame && $("#loading").textContent !== s) $("#loading").textContent = s;
  }
  function message(e) {
    if (
      x &&
      frame &&
      e.source === frame.contentWindow &&
      e.origin === "https://platform.twitter.com"
    ) {
      const event = e.data && e.data["twttr.embed"];
      if (event && event.method === "twttr.private.no_results") {
        clearTimeout(timer);
        status("This post is unavailable.");
      }
      return;
    }
  }
  function show(i) {
    clear();
    index = (i + queue.length) % queue.length;
    const o = queue[index];
    save("at." + app, o.id);
    document.body.classList.add("viewing");
    $("#player").innerHTML =
      '<div class="screen"></div><aside><small>' +
      title +
      " · " +
      (index + 1) +
      " / " +
      queue.length +
      "</small><h2>" +
      esc(o.label) +
      '</h2><p id="loading" role="status">Loading…</p><div class="row">' +
      (queue.length > 1 ? btn("Previous", "prev") + btn("Next", "next") : "") +
      btn("Retry", "retry") +
      link("Open ↗", url(o)) +
      btn("Library", "close") +
      link("‹ Home", "#home") +
      "</div></aside>";
    frame = document.createElement("iframe");
    frame.title = title + " public post";
    frame.allow = "autoplay; fullscreen; encrypted-media";
    frame.referrerPolicy = "no-referrer";
    // Safe with allow-same-origin only because X is a different origin.
    if (x) {
      frame.sandbox =
        "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";
      // Without a matching scheme Chrome paints an opaque white canvas here.
      frame.style.colorScheme = "light";
      frame.style.background = "#080e16";
    }
    // Flicking through posts must not start a full player for each one passed.
    const now = performance.now(),
      wait = now - shown < 600 ? 350 : 0;
    shown = now;
    function start() {
      frame.src = o.player;
      frame.onload = () => {
        if (frame) {
          clearTimeout(timer);
          if ($("#loading").textContent === "Loading…")
            status("Use Open if the post is unavailable.");
        }
      };
      $(".screen").append(frame);
    }
    if (wait) starter = setTimeout(start, wait);
    else start();
    if (!navigator.onLine) status("Offline. Retry after reconnecting.");
    else
      timer = setTimeout(
        () =>
          status(
            "Taking longer than expected. Retry or open on " + title + ".",
          ),
        20000,
      );
  }
  main.onclick = (e) => {
    let a = e.target.dataset.act || "";
    if (a === "suggest") {
      list = [
        ...list,
        ...suggested.filter((s) => !list.some((o) => o.id === s.id)),
      ].slice(0, 24);
      persist();
      draw();
    }
    if (a.startsWith("scope")) {
      let path = list[+a.slice(5)].path;
      scope = scope === path ? "" : path;
      $("#search input").placeholder = scope
        ? "Search " + scope
        : "Search Reddit";
      $("#search input").focus();
      $("#hint").textContent = scope
        ? "Tap Search here again to search all Reddit."
        : "Searching all Reddit.";
    }
    if (a.startsWith("remove")) {
      if (rd) {
        scope = "";
        $("#search input").placeholder = "Search Reddit";
        $("#hint").textContent = "Searching all Reddit.";
      }
      list.splice(+a.slice(6), 1);
      persist();
      draw();
    }
    if (tt && a.startsWith("like:")) {
      const n = a.slice(5),
        on = interests();
      save(
        "interests",
        on.includes(n) ? on.filter((x) => x !== n) : on.concat(n),
      );
      draw();
    }
    if (a === "saved") return stream.open({ id: a });
    if (tt && a.startsWith("play")) return stream.open(list[+a.slice(4)]);
    if (tt && /^(retry|toggle|mute|heart|keep)$/.test(a)) return stream.act(a);
    if (a.startsWith("play")) {
      queue = list.filter((o) => o.player);
      show(queue.indexOf(list[+a.slice(4)]));
    }
    if (["prev", "next", "retry"].includes(a))
      show(index + (a === "next" ? 1 : a === "prev" ? -1 : 0));
    if (a === "close") close();
  };
  function touch(e) {
    startY = e.touches[0].clientY;
  }
  function end(e) {
    if (
      frame &&
      queue.length > 1 &&
      e.target.closest(".screen") &&
      Math.abs(e.changedTouches[0].clientY - startY) > 90
    )
      show(index + (e.changedTouches[0].clientY < startY ? 1 : -1));
  }
  function hide() {
    if (document.hidden && (frame || (tt && stream.active()))) close();
  }
  function offline() {
    clearTimeout(timer);
    if (tt) stream.halt();
    status("Connection lost. Retry after reconnecting.");
  }
  function online() {
    status("Back online · Retry to reconnect.");
  }
  const events = [
    [main, "touchstart", touch],
    [main, "touchend", end],
    [window, "message", message],
    [window, "offline", offline],
    [window, "online", online],
    [document, "visibilitychange", hide],
  ];
  for (const [target, event, fn] of events)
    target.addEventListener(event, fn, { passive: true });
  // Open on content. The library is one tap away.
  const ready = mode !== "Data Saver" && navigator.onLine;
  queue = list.filter((o) => o.player);
  let gone = false;
  if (tt)
    load().then(() => {
      if (gone) return;
      draw();
      if (ready && stream.ready()) stream.open();
    });
  else if (queue.length && ready)
    show(
      Math.max(
        0,
        queue.findIndex((o) => o.id === get("at." + app, "")),
      ),
    );
  return () => {
    gone = true;
    clear();
    if (tt) stream.stop();
    for (const [target, event, fn] of events)
      target.removeEventListener(event, fn);
  };
}
