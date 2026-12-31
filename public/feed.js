// The TikTok feed: one shuffled stream of public videos in TikTok's own player.
// It is never presented as For You, which only TikTok can show.
import { $, get, save, btn, link, mode } from "./atom.js";
const host = "https://www.tiktok.com";
// The videos themselves and the way they are chosen are in foryou.js.
let data = { creators: {}, topics: {} },
  likes = [];
export const load = () =>
  import("/foryou.js").then(
    async (m) => {
      data = m;
      likes = await m.mine(get, save);
    },
    () => {},
  );
export const topics = () => Object.keys(data.topics);
// Someone who has edited their channels keeps exactly those until they choose.
export const interests = () =>
  get("interests", get("list.tiktok", 0) ? [] : topics());
export const taste = () => {
  const t = get("taste", {});
  return { likes: t.likes || [], saves: t.saves || [] };
};
const any = (a) => a[Math.floor(Math.random() * a.length)];
// Everything one library entry can add to the feed.
export function picks(o) {
  const out = [],
    who = o.label.split(" · ").pop();
  const video = (id, path) => out.push({ key: "v" + id, id, who, path });
  const list = (id, count, path) => {
    for (let i = 0; i < count; i++)
      out.push({ key: "l" + id + "." + i, id, index: i, who, path });
  };
  if (o.list) list(o.id.slice(5), 8, o.path);
  else if (o.player) video(o.id, o.path);
  else {
    const [videos, lists] = data.creators[o.id] || [];
    for (const id of (videos || "").split(" ").filter(Boolean))
      video(id, o.id + "/video/" + id);
    for (const entry of (lists || "").split(" ").filter(Boolean)) {
      const [id, count] = entry.split(":");
      list(id, +count, o.id + "/playlist/videos-" + id);
    }
  }
  return out;
}
const source = (p, auto) =>
  host +
  "/player/v1/" +
  p.id +
  "?autoplay=" +
  auto +
  "&loop=0&rel=0&description=1&progress_bar=0&volume_control=0&fullscreen_button=0&timestamp=0" +
  (p.index === undefined
    ? ""
    : "&listType=playlist&list=" + p.id + "&index=" + p.index);
let sound = true; // What the driver wants. Kept from one video to the next.
export function feed(library) {
  let now,
    ahead,
    cover,
    past = [],
    at = -1,
    last,
    total = 0,
    misses = 0,
    moved = -1000,
    playing = false,
    muted = true,
    failed = false,
    timer,
    starter,
    loader,
    asker,
    drag,
    wheeled = 0,
    seen = get("seen.tiktok", []);
  if (!Array.isArray(seen)) seen = [];
  let saved = false;
  const pools = () => {
    if (saved) return [{ id: "saved", topic: "", all: taste().saves }];
    const all = library().map((o) => ({
      id: o.id,
      topic: "Yours",
      all: picks(o),
    }));
    for (const topic of interests())
      for (const id of data.topics[topic] || [])
        if (!all.some((p) => p.id === id))
          all.push({ id, topic, all: picks({ id, label: id }) });
    all.push({
      id: "likes",
      topic: "Likes",
      all: likes.map((id) => ({
        key: "v" + id,
        id,
        who: "From your TikTok likes",
        path: "player/v1/" + id,
      })),
    });
    return all.filter((p) => p.all.length);
  };
  function choose(only) {
    const every = pools();
    total = every.reduce((n, p) => n + p.all.length, 0);
    const from = only ? every.filter((p) => p.id === only.id) : every;
    const unseen = () =>
      from
        .map((p) => ({
          ...p,
          all: p.all.filter((k) => !seen.includes(k.key)),
        }))
        .filter((p) => p.all.length);
    let open = unseen();
    if (!open.length) {
      // Everything has been shown. Start again, without repeating this one.
      const keys = from.reduce((a, p) => a.concat(p.all.map((k) => k.key)), []);
      seen = seen.filter(
        (k) => !keys.includes(k) || (now && k === now.pick.key && total > 1),
      );
      open = unseen();
      if (!open.length) open = from;
    }
    const others = open.filter((p) => p.id !== last);
    const some = others.length ? others : open;
    const pool = data.choose ? data.choose(some, taste().likes) : any(some);
    last = pool.id;
    // Recent videos come up a little more often than playlist ones.
    const recent = pool.all.filter((k) => k.index === undefined),
      older = pool.all.filter((k) => k.index !== undefined);
    const pick = any(
      recent.length && older.length
        ? Math.random() < 0.6
          ? recent
          : older
        : pool.all,
    );
    return { topic: pool.topic, ...pick };
  }
  // Kept in this browser only. TikTok is not told.
  const has = (name) => taste()[name].some((p) => p.key === now.pick.key);
  function mark(name) {
    const t = taste(),
      was = has(name);
    t[name] = t[name].filter((p) => p.key !== now.pick.key);
    if (!was) t[name] = [now.pick, ...t[name]].slice(0, 200);
    save("taste", t);
    marks();
  }
  function marks() {
    $("#heart").textContent = has("likes") ? "Liked" : "Like";
    $("#keep").textContent = has("saves") ? "Saved" : "Save";
  }
  function status(s) {
    if (now && $("#loading").textContent !== s) $("#loading").textContent = s;
  }
  function send(type, to = now) {
    if (to && to.frame.contentWindow)
      to.frame.contentWindow.postMessage(
        { "x-tiktok-player": true, type },
        host,
      );
  }
  // Carry sound on to the next video. The browser may refuse at first and TikTok
  // then mutes itself again, so ask a few times, just after it settles.
  function louder() {
    clearTimeout(asker);
    const mine = now;
    if (sound && muted && (now.asked || 0) < 4)
      asker = setTimeout(() => {
        if (now !== mine || !sound || !muted || !playing) return;
        now.asked = (now.asked || 0) + 1;
        now.loud = performance.now();
        send("unMute");
      }, 150);
  }
  // Sent straight from a tap, which is what Safari insists on.
  function unmute() {
    sound = true;
    now.loud = performance.now();
    now.quiet = false;
    send("unMute");
  }
  function make(pick, auto) {
    const frame = document.createElement("iframe");
    frame.title = "TikTok public video";
    frame.allow = "autoplay; fullscreen; encrypted-media";
    // TikTok meters players per website. Hiding the site name puts Atom in an
    // anonymous pool that is always exhausted. Only the origin is sent.
    frame.referrerPolicy = "origin";
    frame.src = source(pick, auto);
    return { pick, frame };
  }
  // Safari ignores the frame's referrer policy, and TikTok then refuses to play,
  // if an empty frame is added first. The address is always set before this.
  const place = (o) => $(".screen").append(o.frame);
  function drop() {
    clearTimeout(timer);
    clearTimeout(starter);
    clearTimeout(loader);
    clearTimeout(asker);
    for (const o of [now, ahead])
      if (o) {
        o.frame.onload = null;
        o.frame.remove();
      }
    playing = false;
  }
  function show(pick, way = 0) {
    const kept = ahead && ahead.pick === pick ? ahead : null;
    if (kept) ahead = null;
    drop();
    ahead = null;
    failed = false;
    muted = true;
    $("#toggle").hidden = $("#mute").hidden = true;
    $("#who").textContent = pick.who;
    $("#original").href = host + "/" + pick.path;
    seen = seen.filter((k) => k !== pick.key).concat(pick.key);
    if (seen.length > 600) seen = seen.slice(-600);
    save("seen.tiktok", seen);
    const time = performance.now(),
      wait = time - moved < 600 ? 350 : 0;
    moved = time;
    if (kept) {
      now = kept;
      now.frame.style.cssText = "";
      now.wanted = true;
      status("Loading…");
      if (now.ready) {
        send("play");
        // Asked during the swipe itself, so the browser sees the touch behind it.
        if (sound) unmute();
      }
    } else {
      // Sound and motion only ever follow a tap inside Atom.
      const tapped =
        navigator.userActivation && navigator.userActivation.hasBeenActive;
      now = make(pick, tapped && mode !== "Data Saver" ? 1 : 0);
      status("Loading…");
      now.frame.onload = () => {
        if ($("#loading").textContent === "Loading…")
          status("Tap the video to start.");
      };
      // Flicking past videos must not start a full player for each one.
      const mine = now;
      if (wait) starter = setTimeout(() => place(mine), wait);
      else place(mine);
    }
    marks();
    cover.style.pointerEvents = "";
    if (way && mode === "Balanced" && now.frame.animate)
      now.frame.animate(
        [
          { transform: "translateY(" + way * 45 + "vh)", opacity: 0.3 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 200, easing: "ease-out" },
      );
    if (!navigator.onLine) status("Offline. Retry after reconnecting.");
    else
      timer = setTimeout(
        () => status("Taking longer than expected. Swipe on, or Retry."),
        20000,
      );
  }
  function move(way) {
    if (!now) return;
    if (way < 0) {
      if (at > 0) show(past[--at], way);
      return;
    }
    if (total < 2) return;
    if (!past[++at]) past[at] = ahead ? ahead.pick : choose();
    if (past.length > 50) {
      past.shift();
      at--;
    }
    show(past[at], way);
  }
  // The next video waits, paused, behind the current one. Swiping reveals it.
  // TikTok's player ignores commands until it has started, so it starts muted
  // and is paused straight away.
  function prepare() {
    if (ahead || failed || !playing || mode !== "Balanced" || total < 2) return;
    if (!navigator.onLine) return;
    if (!past[at + 1]) past[at + 1] = choose();
    ahead = make(past[at + 1], 1);
    ahead.frame.style.cssText =
      "position:absolute;top:0;left:0;right:0;visibility:hidden";
    place(ahead);
  }
  function message(e) {
    if (!now || e.origin !== host || !e.data) return;
    const next = ahead && e.source === ahead.frame.contentWindow;
    if (!next && e.source !== now.frame.contentWindow) return;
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
    if (next) {
      if (type === "onPlayerReady") ahead.ready = true;
      if (type === "onStateChange" && value === 1) send("pause", ahead);
      if (type === "onPlayerError") {
        // Choose something else at the next swipe. Do not try again now.
        ahead.frame.remove();
        ahead = null;
        past.length = at + 1;
        failed = true;
      }
      return;
    }
    if (type === "onPlayerReady") {
      clearTimeout(timer);
      now.ready = true;
      if (now.wanted) send("play");
      else status("Tap the video to start.");
    }
    if (type === "onStateChange") {
      clearTimeout(timer);
      // The pause sent while it was waiting can land just after the swipe.
      if (value === 2 && now.wanted) return send("play");
      // Safari can pause a video whose sound comes on without a tap, such as
      // after a scroll. Carry on muted, and try again with the next video. The
      // window is generous because a slow car can take a while to answer.
      if (value === 2 && now.loud && performance.now() - now.loud < 3000) {
        now.loud = 0;
        now.quiet = true;
        now.asked = 4;
        send("mute");
        return send("play");
      }
      if (value === 1) now.wanted = false;
      now.ready = true;
      playing = value === 1;
      if (playing) {
        misses = 0;
        cover.style.pointerEvents = "";
        louder();
        clearTimeout(loader);
        loader = setTimeout(prepare, 1500);
      }
      $("#toggle").hidden = false;
      $("#toggle").textContent = playing ? "Pause" : "Play";
      if (value === 0 && total > 1) return move(1);
      status(
        {
          "-1": "Tap to play",
          0: "Finished",
          1:
            now.quiet || (sound && muted && now.asked > 3)
              ? "Playing without sound · tap for sound"
              : "Playing",
          2: "Paused",
          3: "Buffering…",
        }[value] || "Ready",
      );
    }
    if (type === "onMute") {
      muted = !!value;
      $("#mute").hidden = false;
      $("#mute").textContent = muted ? "Unmute" : "Mute";
      if (!muted && playing && !now.quiet) status("Playing");
      louder();
    }
    if (type === "onPlayerError") {
      clearTimeout(timer);
      const code = value && value.errorCode;
      // Deleted or private: move on, but give up after a few in a row.
      if (code === 1001 && ++misses < Math.min(total, 6)) return move(1);
      if (code === 3002) cover.style.pointerEvents = "none";
      status(
        code === 1001
          ? "This post is unavailable."
          : code === 2005
            ? "TikTok is busy. Wait a few minutes, then Retry."
            : code === 3002
              ? "Tap the video to start."
              : "Playback failed. Swipe on, or Retry.",
      );
    }
  }
  function toggle() {
    if (playing) {
      now.loud = 0;
      return send("pause");
    }
    // Opened without a tap, the player is asleep. This tap allows autoplay.
    if (!now.ready) return show(now.pick);
    send("play");
    // If the browser wants the tap inside TikTok's frame, let it through.
    const mine = now;
    setTimeout(() => {
      if (now === mine && now && !playing) cover.style.pointerEvents = "none";
    }, 1500);
  }
  const gestures = {
    pointerdown(e) {
      drag = { y: e.clientY, time: performance.now(), id: e.pointerId };
      cover.setPointerCapture(e.pointerId);
    },
    pointermove(e) {
      if (drag && now && mode === "Balanced")
        now.frame.style.transform =
          "translateY(" + (e.clientY - drag.y) + "px)";
    },
    pointerup(e) {
      if (!drag || !now) return;
      const y = e.clientY - drag.y,
        fast = Math.abs(y) / (performance.now() - drag.time + 1) > 0.5;
      drag = null;
      now.frame.style.transform = "";
      if (Math.abs(y) < 12) {
        // Sound was wanted but refused. This tap is what allows it.
        if (playing && muted && sound && (now.quiet || now.asked > 3)) unmute();
        else toggle();
      } else if (Math.abs(y) > 60 || (fast && Math.abs(y) > 25))
        move(y < 0 ? 1 : -1);
    },
    pointercancel() {
      drag = null;
      if (now) now.frame.style.transform = "";
    },
    wheel(e) {
      // One trackpad flick sends many events. Take the first, then wait.
      const time = performance.now(),
        fresh = time - wheeled > 250;
      wheeled = time;
      if (fresh && Math.abs(e.deltaY) > 3) move(e.deltaY > 0 ? 1 : -1);
    },
  };
  function key(e) {
    if (!now || /^(INPUT|BUTTON|A)$/.test(e.target.tagName)) return;
    if (e.key === "ArrowDown") move(1);
    if (e.key === "ArrowUp") move(-1);
    if (e.key === " ") toggle();
  }
  function close() {
    drop();
    now = ahead = null;
    past = [];
    at = -1;
    $("#player").innerHTML = "";
    document.body.classList.remove("viewing");
  }
  addEventListener("message", message);
  document.addEventListener("keydown", key);
  return {
    ready: () => pools().length,
    open(only) {
      close();
      saved = !!only && only.id === "saved";
      const first = choose(only);
      document.body.classList.add("viewing");
      $("#player").innerHTML =
        '<div class="screen" style="position:relative;overflow:hidden"><div id="cover" style="position:absolute;top:0;right:0;bottom:0;left:0;z-index:1;touch-action:none"></div></div><aside><small>Atom For You · picked by Atom, not TikTok</small><h2 id="who"></h2><p id="loading" role="status"></p><div class="row"><button id="heart" data-act="heart">Like</button><button id="keep" data-act="keep">Save</button><button hidden id="toggle" data-act="toggle">Play</button><button hidden id="mute" data-act="mute">Mute</button></div><div class="quiet">' +
        link("My TikTok For You ↗", host + "/foryou") +
        link("Open ↗", host).replace("<a ", '<a id="original" ') +
        btn("Retry", "retry") +
        btn("Library", "close") +
        link("‹ Home", "#home") +
        "</div></aside>";
      cover = $("#cover");
      for (const name in gestures)
        cover.addEventListener(name, gestures[name], { passive: true });
      past = [first];
      at = 0;
      show(first);
    },
    act(a) {
      if (a === "retry" && now) show(now.pick);
      if (a === "heart" && now) mark("likes");
      if (a === "keep" && now) mark("saves");
      if (a === "toggle") toggle();
      if (a === "mute") {
        if (muted) return unmute();
        sound = false;
        now.loud = 0;
        send("mute");
      }
    },
    active: () => !!now,
    status,
    halt: () => clearTimeout(timer),
    close,
    stop() {
      close();
      removeEventListener("message", message);
      document.removeEventListener("keydown", key);
    },
  };
}
