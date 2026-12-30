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
} from "./atom.js";
import { item } from "./library.js";
export function open() {
  const app = route,
    tt = app === "tiktok",
    ig = app === "instagram",
    rd = app === "reddit",
    x = app === "x",
    base = "https://" + (x ? "" : "www.") + app + ".com/",
    key = "list." + app,
    title = apps[names.indexOf(app)];
  const paths = tt
    ? { "For You": "foryou", Following: "following", Explore: "explore" }
    : ig
      ? { Reels: "reels/", "Feed & Stories": "", Explore: "explore/" }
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
    ? "Video link, ID or @creator"
    : ig
      ? "Reel link, post link or @creator"
      : rd
        ? "r/community or thread link"
        : "Post link or @account";
  const example = item("tiktok", "@scout2015/video/6718335390845095173");
  let list = get(key, [])
      .map((raw) => item(app, raw))
      .filter(Boolean),
    index = 0,
    queue = [],
    timer,
    starter,
    shown = -1000,
    frame,
    startY,
    playing = false,
    muted = false;
  const url = (o) => base + o.path;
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
    (ig ? "Instagram username" : "Search " + title) +
    '"><button>' +
    (ig ? "Profile" : "Search") +
    ' ↗</button></form><small id="hint">' +
    (tt ? "For You uses your TikTok session. " : "") +
    "Sign in on " +
    title +
    ". Return with browser Back.</small></section><section><h2>" +
    (tt
      ? "Your queue"
      : ig
        ? "Creators & Reels"
        : rd
          ? "Communities & threads"
          : "Accounts & posts") +
    '</h2><form class="row" id="add"><input required maxlength="350" aria-label="' +
    hint +
    '" placeholder="' +
    hint +
    '"><button>Save</button></form><p id="msg" role="status"></p><div id="queue"></div></section></div><div id="player"></div>';
  function draw() {
    $("#queue").innerHTML =
      list
        .map(
          (o, i) =>
            '<div class="entry">' +
            (o.player
              ? btn((tt ? "Play · " : "View · ") + o.label, "play" + i)
              : link(o.label + " ↗", url(o))) +
            btn("Remove", "remove" + i) +
            (o.community
              ? '<div class="row">' +
                link("New ↗", url(o) + "new/") +
                link("Top today ↗", url(o) + "top/?t=day") +
                btn("Search here", "scope" + i) +
                "</div>"
              : ig && !o.player
                ? link("Reels ↗", url(o) + "reels/")
                : rd
                  ? link("Classic ↗", "https://old.reddit.com/" + o.path)
                  : "") +
            "</div>",
        )
        .join("") +
      (list.length
        ? ""
        : "<small>Saved on this device. " +
          (tt
            ? "Only public posts you choose appear here."
            : "Add a link or name above.") +
          "</small>") +
      (tt && !list.some((o) => o.player)
        ? '<div class="row">' + btn("Try a public sample", "sample") + "</div>"
        : "");
  }
  draw();
  let scope = "";
  $("#search").onsubmit = (e) => {
    e.preventDefault();
    let q = e.target.elements[0].value.trim();
    if (!q) return;
    if (ig) {
      let o = item(app, q);
      if (!o || o.player) {
        $("#hint").textContent = "Enter a valid Instagram username.";
        return;
      }
      location.href = url(o);
      return;
    }
    location.href =
      base +
      (rd
        ? scope + "search/?" + (scope ? "restrict_sr=on&" : "") + "q="
        : "search?q=") +
      encodeURIComponent(q);
  };
  $("#add").onsubmit = (e) => {
    e.preventDefault();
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
  function send(type) {
    if (frame && tt)
      frame.contentWindow.postMessage(
        { "x-tiktok-player": true, type },
        "https://www.tiktok.com",
      );
  }
  function clear() {
    clearTimeout(timer);
    clearTimeout(starter);
    if (frame) {
      frame.onload = null;
      frame.remove();
      frame = null;
    }
    playing = muted = false;
    document.body.classList.remove("viewing");
  }
  function close() {
    clear();
    $("#player").innerHTML = "";
  }
  function status(s) {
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
    if (
      !tt ||
      !frame ||
      e.source !== frame.contentWindow ||
      e.origin !== "https://www.tiktok.com" ||
      !e.data
    )
      return;
    let data = e.data;
    if (typeof data === "string") {
      if (data.length > 4096) return;
      try {
        data = JSON.parse(data);
      } catch {
        return;
      }
    }
    if (!data || data["x-tiktok-player"] !== true) return;
    const { type, value } = data;
    if (type === "onPlayerReady") {
      clearTimeout(timer);
      status("Tap the video to start.");
    }
    if (type === "onStateChange") {
      clearTimeout(timer);
      playing = value === 1;
      $("#toggle").hidden = false;
      $("#toggle").textContent = playing ? "Pause" : "Play";
      status(
        {
          "-1": "Tap to play",
          0: "Finished",
          1: "Playing",
          2: "Paused",
          3: "Buffering…",
        }[value] || "Ready",
      );
    }
    if (type === "onMute") {
      muted = !!value;
      $("#mute").hidden = false;
      $("#mute").textContent = muted ? "Unmute" : "Mute";
    }
    if (type === "onPlayerError") {
      clearTimeout(timer);
      status(
        value && value.errorCode === 1001
          ? "This post is unavailable."
          : "Playback failed. Retry or open TikTok.",
      );
    }
  }
  function show(i) {
    clear();
    index = (i + queue.length) % queue.length;
    const o = queue[index];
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
      (tt
        ? '<button hidden id="toggle" data-act="toggle">Play</button><button hidden id="mute" data-act="mute">Mute</button>'
        : "") +
      (queue.length > 1 ? btn("Previous", "prev") + btn("Next", "next") : "") +
      btn("Retry", "retry") +
      link("Open ↗", url(o)) +
      btn("Close", "close", true) +
      "</div></aside>";
    frame = document.createElement("iframe");
    frame.title = title + " public post";
    frame.allow = "fullscreen";
    frame.referrerPolicy = "no-referrer";
    // Safe with allow-same-origin only because X is a different origin.
    if (x) {
      frame.sandbox =
        "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";
      // Without a matching scheme Chrome paints an opaque white canvas here.
      frame.style.colorScheme = "light";
      frame.style.background = "#080e16";
    }
    $(".screen").append(frame);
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
            status(
              tt
                ? "Tap the video to start."
                : "Use Open if the post is unavailable.",
            );
        }
      };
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
    if (a === "sample") {
      queue = [example];
      show(0);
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
    if (a.startsWith("play")) {
      queue = list.filter((o) => o.player);
      show(queue.indexOf(list[+a.slice(4)]));
    }
    if (["prev", "next", "retry"].includes(a))
      show(index + (a === "next" ? 1 : a === "prev" ? -1 : 0));
    if (a === "toggle") send(playing ? "pause" : "play");
    if (a === "mute") send(muted ? "unMute" : "mute");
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
    if (document.hidden && frame) close();
  }
  function offline() {
    clearTimeout(timer);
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
  return () => {
    clear();
    for (const [target, event, fn] of events)
      target.removeEventListener(event, fn);
  };
}
