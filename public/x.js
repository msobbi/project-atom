// X, drawn by Atom from the public posts of chosen accounts. The Worker reads
// them through Weir, or Open RSS when Weir cannot answer, so there is no X
// sign-in or script here. X's own frame loads only when a full post is asked
// for. This is never X's For You. The file is loaded only when X is opened, and
// Atom's own helpers are handed to it.
let $,
  main,
  get,
  save,
  mode,
  btn,
  link,
  esc,
  item,
  gate,
  ago,
  bar,
  back,
  line,
  pager,
  story;
const starters = {
    Football: ["FabrizioRomano", "David_Ornstein"],
    PSG: ["PSG_English", "PSG_inside"],
    Apple: ["markgurman", "9to5mac"],
    Tesla: ["Tesla", "TeslaNewswire"],
    Tech: ["MKBHD"],
    Gaming: ["RockstarGames"],
    Movies: ["DiscussingFilm"],
    News: ["abcnews", "BBCBreaking"],
  },
  gap = 1500,
  most = 40,
  embed = "https://platform.twitter.com";
// The waits for Open RSS and for more free Weir credits. Both are stored, so a
// reload keeps them. Any other trouble with Weir is only remembered for now.
let hold = 0,
  rest = 0,
  last = 0,
  trouble;
export function open(atom, library) {
  ({
    $,
    main,
    get,
    save,
    mode,
    btn,
    link,
    esc,
    item,
    gate,
    ago,
    bar,
    back,
    line,
    pager,
    story,
  } = atom);
  hold = get("x.hold", 0);
  rest = get("x.rest", 0);
  trouble = 0;
  let stop = () => {};
  function feed() {
    stop();
    stop = read(() => {
      stop();
      const close = library(),
        click = main.onclick;
      $("main .row").insertAdjacentHTML("beforeend", btn("Done", "feed", true));
      main.onclick = (e) =>
        e.target.dataset.act === "feed" ? feed() : click(e);
      stop = close;
    });
  }
  feed();
  return () => stop();
}
// Accounts someone saved before this screen existed come along as "Yours".
function first() {
  const old = get("list.x", []),
    yours = (Array.isArray(old) ? old : [])
      .map((raw) => item("x", String(raw)))
      .filter((o) => o && !o.player)
      .map((o) => o.path);
  return { ...(yours.length && { Yours: yours }), ...starters };
}
function read(toLibrary) {
  let groups = get("x.groups", 0) || first(),
    cache = get("x", {}),
    saved = get("x.saved", []),
    tab = "",
    who = "",
    offset = 0,
    rows = [],
    view = "",
    current,
    group = "",
    live = true,
    busy = false,
    again = false,
    wide = mode === "Data Saver",
    sleeping,
    wake,
    slow,
    top = 0;
  if (typeof cache !== "object") cache = {};
  if (!Array.isArray(saved)) saved = [];
  const ctrl = new AbortController(),
    size = { Balanced: 20, Performance: 10 }[mode] || 8;
  const entry = (n) => cache[n.toLowerCase()] || { posts: [] };
  const everyone = () => {
    const found = {};
    for (const g in groups)
      for (const n of groups[g]) found[n.toLowerCase()] = n;
    return Object.values(found);
  };
  const shown = () =>
    who ? [who] : tab === "Saved" ? [] : tab ? groups[tab] || [] : everyone();
  main.innerHTML =
    '<div id="tabs" class="bar"></div><div id="options" class="quiet" hidden></div>' +
    gate("X") +
    '<div id="posts"></div>';
  const info = $("#info"),
    access = $("#access");
  const lock = (on) => (access.hidden = !on);
  const say = (text, ok) => {
    info.textContent = text;
    info.className = ok ? "ok" : "";
  };
  const clock = (t) =>
    new Date(t).toLocaleString("en-AU", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      ...(new Date(t).toDateString() !== new Date().toDateString() && {
        day: "numeric",
        month: "short",
      }),
    });
  // The oldest list on screen decides, so nothing looks newer than it is.
  const since = () => {
    const times = shown()
      .filter((n) => entry(n).posts.length)
      .map((n) => entry(n).time);
    return times.length
      ? "Showing saved posts, last updated " + clock(Math.min(...times)) + ". "
      : "";
  };
  lock(!get("key", ""));
  if (!get("key", ""))
    say("Enter your access code. It is the same one as News.");
  access.onsubmit = (e) => {
    e.preventDefault();
    save("key", access.elements[0].value.trim());
    access.elements[0].value = "";
    lock(false);
    refresh();
  };
  // A post that may give something away keeps its place, but not its words.
  function spoils(p) {
    const text = p.text.replace(/[\uFE0F\u20E3]/g, ""),
      low = text.toLowerCase();
    return (
      (get("x.scores", false) &&
        /(^|\D)\d{1,2} ?[-–—] ?\d{1,2}(?!\d)|\bfull[- ]?time\b|\bFT\b/i.test(
          text,
        )) ||
      get("x.hide", "")
        .split(",")
        .some((w) => w.trim() && low.includes(w.trim().toLowerCase()))
    );
  }
  // X shortens every link, so the address itself says nothing.
  const tco = /\s*https:\/\/t\.co\/\w+/g,
    plain = (p) => p.text.replace(tco, "");
  const title = (p) =>
    spoils(p)
      ? "Hidden, may be a spoiler. Tap to read."
      : plain(p).replace(/\s+/g, " ").slice(0, 220) +
          (p.text.length > 220 ? "…" : "") ||
        (p.video ? "Video" : p.images ? "Photo" : "Post");
  const note = (p) =>
    "@" +
    p.by +
    " · " +
    ago(p.date) +
    (p.video
      ? " · " + p.video
      : p.images
        ? " · Photo"
        : p.more
          ? " · Video or link"
          : "");
  function collect() {
    if (tab === "Saved" && !who) return saved;
    return shown()
      .reduce((all, n) => all.concat(entry(n).posts), [])
      .filter((p) => !p.reply || get("x.replies", false))
      .sort((a, b) => b.date - a.date);
  }
  function draw() {
    if (view) return;
    const tabs = { All: "tab:" },
      use = get("x.use", {});
    for (const g in groups) tabs[g] = "tab:" + g;
    $("#tabs").innerHTML = who ? back : bar(tabs, tab || "All");
    $("#options").hidden = !wide || !!who;
    $("#options").innerHTML =
      btn("Refresh", "refresh") +
      btn("Saved", "tab:Saved", tab === "Saved") +
      btn("Accounts and spoilers", "accounts") +
      btn("Post links", "library") +
      link("My X For You ↗", "https://x.com/home") +
      link("Posts by Weir ↗", "https://weirapp.io/") +
      link("and Open RSS ↗", "https://openrss.org/") +
      (use.resets > Date.now() ? "<a>" + use.text + "</a>" : "");
    rows = collect();
    if (offset >= rows.length) offset = 0;
    const end = Math.min(rows.length, offset + size),
      { name, bio } = who ? entry(who) : {};
    $("#posts").innerHTML =
      (who
        ? '<div class="story"><h2>' +
          esc(name || "@" + who) +
          "</h2><small>@" +
          esc(who) +
          "</small>" +
          (bio ? "<p>" + esc(bio) + "</p>" : "") +
          "</div>"
        : "") +
      rows
        .slice(offset, end)
        .map((p, i) => line("open:" + (offset + i), title(p), note(p)))
        .join("") +
      (rows.length
        ? pager(offset, end, rows.length) +
          (tab === "Saved"
            ? ""
            : "<small>Newest posts from accounts you chose. Not X’s For You.</small>")
        : tab === "Saved"
          ? "<p>Posts you save appear here.</p>"
          : !shown().length
            ? "<p>Add an account to start this feed.</p>"
            : "");
  }
  // X makes a smaller copy, which costs the car far less to draw.
  const photo = (src) =>
    "<img " +
    (current.video ? 'data-act="full" ' : "") +
    'alt="" decoding="async" referrerpolicy="no-referrer" src="' +
    esc(src) +
    '?name=small">';
  const kept = () => saved.some((s) => s.id === current.id);
  function show(p) {
    if (!view) top = scrollY;
    view = "post";
    current = p;
    $("#tabs").innerHTML = back;
    $("#options").hidden = true;
    const all = p.images || [],
      out = p.out || (p.text.match(tco) || [""])[0].trim();
    $("#posts").innerHTML = story(
      entry(p.by).name || "@" + p.by,
      note(p),
      '<div id="body">' +
        (plain(p) ? "<p>" + esc(plain(p)) + "</p>" : "") +
        (!all.length
          ? ""
          : mode === "Data Saver"
            ? btn("Show photo", "photo:0")
            : photo(all[0])) +
        (all.length > 1 ? btn("More photos", "photo:1") : "") +
        (p.quote
          ? "<p>@" + esc(p.quote.by) + ": " + esc(p.quote.text) + "</p>"
          : "") +
        "</div>",
      btn(
        p.video ? "Watch video" : "Full post",
        "full",
        !!(p.video || p.more),
      ) +
        btn(kept() ? "Saved ✓" : "Save", "save") +
        btn("@" + p.by, "who:" + p.by) +
        (out ? link("Link ↗", out) : "") +
        link("X ↗", "https://x.com/" + p.by + "/status/" + p.id),
    );
    scrollTo(0, 0);
  }
  function halt() {
    clearTimeout(slow);
    const frame = $("#body iframe");
    if (frame) frame.remove();
  }
  // X's own view of one post, with its video, quoted post and link. It has a
  // separate address, so its scripts cannot read anything kept by Atom.
  function full() {
    const box = $("#body");
    halt();
    if (!navigator.onLine)
      return say("Offline. " + (current ? "The text above is saved." : ""));
    box.innerHTML = '<small id="loading" role="status">Loading…</small>';
    const frame = document.createElement("iframe");
    frame.title = "Post on X";
    frame.allow = "autoplay; fullscreen; encrypted-media";
    frame.referrerPolicy = "no-referrer";
    frame.sandbox =
      "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox";
    frame.style.cssText =
      "display:block;border:0;width:100%;max-width:550px;height:420px;margin:20px 0;color-scheme:light";
    frame.src =
      embed + "/embed/Tweet.html?dnt=true&theme=dark&id=" + current.id;
    frame.onload = () => {
      clearTimeout(slow);
      if ($("#loading")) $("#loading").textContent = "";
    };
    slow = setTimeout(() => {
      if ($("#loading"))
        $("#loading").textContent = "X is slow to answer. Try X ↗.";
    }, 20000);
    box.append(frame);
  }
  function heard(e) {
    const frame = $("#body iframe");
    if (!frame || e.source !== frame.contentWindow || e.origin !== embed)
      return;
    const event = (e.data && e.data["twttr.embed"]) || {},
      { height } = (event.params && event.params[0]) || {};
    if (event.method === "twttr.private.resize" && height > 0)
      frame.style.height = Math.min(3000, Math.ceil(height)) + "px";
    if (event.method === "twttr.private.no_results") {
      show(current);
      $("#body").insertAdjacentHTML(
        "beforeend",
        "<small>X no longer shows this post.</small>",
      );
    }
  }
  function hide() {
    if (document.hidden && $("#body iframe")) {
      halt();
      show(current);
    }
  }
  function broken(e) {
    if (e.target.tagName === "IMG")
      e.target.outerHTML = "<small>Photo unavailable here.</small>";
  }
  addEventListener("message", heard);
  document.addEventListener("visibilitychange", hide);
  main.addEventListener("error", broken, true);
  // Accounts, their categories, and what to keep hidden.
  function accounts(message = "") {
    if (!view) top = 0;
    view = "accounts";
    if (!groups[group]) group = Object.keys(groups)[0] || "";
    const words = get("x.hide", "");
    $("#tabs").innerHTML =
      back +
      "<div>" +
      Object.keys(groups)
        .map((g) => btn(g, "group:" + g, g === group))
        .join("") +
      "</div>";
    $("#options").hidden = true;
    $("#posts").innerHTML =
      '<form id="add" class="row"><input required maxlength="900" autocomplete="off" aria-label="Accounts or a new category" placeholder="@account, or a new category"><button>Add</button></form><small id="msg" role="status">' +
      esc(message) +
      "</small>" +
      (groups[group] || [])
        .map(
          (n) =>
            '<div class="quiet">' +
            btn("@" + n, "who:" + n) +
            btn("Remove", "remove:" + n) +
            "</div>",
        )
        .join("") +
      (group && !groups[group].length
        ? '<div class="quiet">' + btn("Remove " + group, "ungroup") + "</div>"
        : "") +
      '<h2>Spoilers and replies</h2><form id="hide" class="row"><input maxlength="300" autocomplete="off" aria-label="Words to hide" placeholder="Words to hide, with commas" value="' +
      esc(words) +
      '"><button>Save</button></form><div class="quiet">' +
      btn(
        get("x.scores", false) ? "Scores hidden ✓" : "Hide scores",
        "scores",
        get("x.scores", false),
      ) +
      btn(
        get("x.replies", false) ? "Replies shown ✓" : "Show replies",
        "replies",
        get("x.replies", false),
      ) +
      "</div>";
    $("#add").onsubmit = add;
    $("#hide").onsubmit = (e) => {
      e.preventDefault();
      save("x.hide", e.target.elements[0].value.trim());
      accounts("Saved.");
    };
  }
  function add(e) {
    e.preventDefault();
    const text = e.target.elements[0].value.trim();
    if (!/@|\.com\//.test(text)) {
      if (!/^[\w &'-]{2,20}$/.test(text) || /^(all|saved)$/i.test(text))
        return accounts("Start an account with @, such as @PSG_English.");
      const same = Object.keys(groups).find(
        (g) => g.toLowerCase() === text.toLowerCase(),
      );
      group = same || text;
      if (!same) save("x.groups", (groups = { ...groups, [text]: [] }));
      return accounts("Now add accounts to " + group + ".");
    }
    if (!group) return accounts("Add a category first.");
    const bad = [],
      list = groups[group].slice();
    for (const part of text.split(/[\s,]+/).filter(Boolean)) {
      const o = /^@|\.com\//.test(part) && item("x", part);
      if (!o || o.player) bad.push(part);
      else if (!list.some((n) => "@" + n.toLowerCase() === o.id))
        list.unshift(o.path);
    }
    const next = { ...groups, [group]: list },
      total = new Set(
        Object.values(next)
          .reduce((a, b) => a.concat(b), [])
          .map((n) => n.toLowerCase()),
      ).size;
    if (total > most)
      return accounts(
        "That makes " + total + ". The limit is " + most + ", so remove some.",
      );
    save("x.groups", (groups = next));
    accounts(
      bad.length ? "Not accounts: " + bad.join(", ").slice(0, 200) : "Added.",
    );
  }
  const pause = (ms) =>
    new Promise((done) => {
      wake = done;
      sleeping = setTimeout(done, ms);
    });
  // Every request to the Worker passes here. Open RSS asks for space between.
  async function ask(query) {
    const rss = query[0] === "u",
      wait = last + gap - Date.now();
    if (rss && wait > 0) await pause(wait);
    if (!live) throw 0;
    if (rss) last = Date.now();
    const one = new AbortController(),
      end = () => one.abort(),
      timer = setTimeout(end, 25000);
    ctrl.signal.addEventListener("abort", end);
    try {
      const r = await fetch("/x?" + query, {
        headers: { "X-Atom-Key": get("key", "") },
        signal: one.signal,
      });
      const { status } = r,
        body = status === 403 ? {} : await r.json();
      if (body.use) save("x.use", body.use);
      if (rss && status === 429)
        save("x.hold", (hold = Date.now() + body.wait * 1000));
      return { status, body };
    } finally {
      clearTimeout(timer);
      ctrl.signal.removeEventListener("abort", end);
    }
  }
  // Without an answer the saved posts stay, still dated when they arrived. at
  // is how far Weir has looked, so that only newer posts are paid for.
  function keep(name, wait, body, why) {
    const { posts, time = 0, name: called, bio, at, rss } = entry(name),
      seen = {};
    cache[name.toLowerCase()] = {
      until: Date.now() + wait * 1000,
      ...(body
        ? {
            time: Date.now(),
            posts: (body.at
              ? body.posts.concat(posts)
              : at
                ? posts.concat(body.posts)
                : body.posts
            )
              .filter((p) => !seen[p.id] && (seen[p.id] = 1))
              .sort((a, b) => b.date - a.date)
              .slice(0, 20),
            name: body.name || called,
            bio: body.bio || bio,
            ...(body.at ? { at: body.at } : { at, rss: 1 }),
          }
        : { time, posts, name: called, bio, at, rss, old: why || 1 }),
    };
    const newest = Object.keys(cache)
      .sort((a, b) => cache[b].time - cache[a].time)
      .slice(0, most + 5);
    cache = Object.fromEntries(newest.map((k) => [k, cache[k]]));
    save("x", cache);
  }
  // One search covers up to ten accounts. Anyone a busy account pushed out is
  // asked for again without it.
  async function search(asked) {
    let tries = 0,
      queue = shown().filter((n) => {
        const { until, rss, time } = entry(n);
        return (
          !(until > Date.now()) || (asked && (rss || Date.now() - time > 12e4))
        );
      });
    if (asked && trouble === 1) trouble = 0;
    while (live && queue.length && !trouble && !again && rest <= Date.now()) {
      const fresh = !entry(queue[0]).at,
        names = queue.filter((n) => !entry(n).at === fresh).slice(0, 10);
      say(tries ? "Weir is busy…" : "Loading…", rows.length);
      let status, body;
      try {
        ({ status, body } = await ask(
          "from=" +
            names +
            "&since=" +
            Math.min(...names.map((n) => entry(n).at || 0)) +
            (get("x.replies", false) ? "&replies=1" : ""),
        ));
      } catch (e) {
        // No answer at all. Open RSS is next.
      }
      if (!live) return;
      if (status === 403) return true;
      if (status === 200) {
        const { found, at } = body;
        for (const n in found) keep(n, 1800, { ...found[n], at });
        queue = queue.filter((n) => !found[n]);
        tries = 0;
        if (!scrollY && !offset) draw();
      } else if (status === 402)
        save("x.rest", (rest = Date.now() + body.wait * 1000));
      else if (status === 429 && body.wait < 16 && ++tries < 4)
        await pause(body.wait * 1000);
      else trouble = (body && body.why) || 1;
    }
  }
  async function refresh(asked) {
    if (!get("key", "")) return lock(true);
    if (busy) return (again = true);
    if (!navigator.onLine) return say("Offline. " + since());
    // A locked account is worth asking again as soon as someone says so.
    const due = () =>
      shown().filter(
        (n) => !(entry(n).until > Date.now()) || (asked && entry(n).old === 2),
      );
    const tries = {},
      began = Date.now();
    busy = true;
    let denied = await search(asked),
      setup = false,
      queue = due();
    if (!live) return;
    while (live && queue.length && !denied && !again && hold <= Date.now()) {
      const n = queue.shift();
      say("Loading @" + n + "…", rows.length);
      try {
        const { status, body } = await ask("u=" + n);
        if (!live) return;
        if (status === 403) denied = true;
        else if (body.setup) {
          setup = true;
          break;
        } else if (status === 200 && body.preparing) {
          // Open RSS builds a feed on its first request. Look again shortly.
          if ((tries[n] = (tries[n] || 0) + 1) < 5) {
            queue.push(n);
            if (queue.length === 1) await pause(4000);
            continue;
          }
          keep(n, 900);
        } else if (status === 200) {
          keep(n, Math.max(900, body.wait), body);
          // Nothing moves under a finger that is already reading.
          if (!scrollY && !offset) draw();
        } else if (status === 429) break;
        else if (status === 424) keep(n, 21600, 0, 2);
        else keep(n, status === 404 ? 86400 : 900, 0, status === 404 ? 3 : 1);
      } catch (e) {
        if (!live) return;
        keep(n, 0);
      }
    }
    if (!live) return;
    busy = false;
    if (again) {
      again = false;
      return refresh();
    }
    if (denied) {
      save("key", "");
      lock(true);
      return say("Check your access code.");
    }
    if (!scrollY) draw();
    if (setup)
      return say(since() + "Add the Open RSS token to Atom, then Refresh.");
    const late = asked || shown().some((n) => !(entry(n).until > Date.now())),
      why =
        late && rest > Date.now()
          ? "Today’s free credits are used. More after " + clock(rest) + ". "
          : trouble === 3
            ? "X needs a new Weir key. "
            : late && hold > Date.now()
              ? (trouble === 1 ? "Weir did not answer. " : "") +
                "Open RSS asked Atom to wait until " +
                clock(hold) +
                ". "
              : "",
      off = shown().filter((n) => entry(n).old),
      kind = (k) =>
        off
          .filter((n) => entry(n).old === k)
          .map((n) => "@" + n)
          .join(", ");
    // Nothing was due, or nothing came.
    const same =
      asked && shown()[0] && shown().every((n) => entry(n).time < began);
    const bad = why || off.length;
    say(
      bad
        ? why +
            (why || kind(1) ? since() : "") +
            (kind(1) ? "Unavailable now: " + kind(1) + ". " : "") +
            (kind(2) ? "Needs the Open RSS token: " + kind(2) + ". " : "") +
            (kind(3) ? "Not found: " + kind(3) + "." : "")
        : !same
          ? "Updated"
          : "Up to date." +
            (shown().every((n) => entry(n).rss)
              ? " Open RSS has nothing newer until about " +
                clock(Math.min(...shown().map((n) => entry(n).until))) +
                "."
              : ""),
      !bad && !same && rows.length,
    );
  }
  const auto = () => mode !== "Data Saver" && refresh();
  function flip(k) {
    save("x." + k, !get("x." + k, false));
    accounts();
  }
  main.onclick = (e) => {
    const from = e.target.closest("[data-act]");
    if (!from) return;
    const [k, n] = from.dataset.act.split(":");
    if (k === "library") return toLibrary();
    if (k === "refresh") return refresh(true);
    if (k === "open") return show(rows[+n]);
    if (k === "back") {
      const from = view;
      halt();
      view = "";
      if (!from) {
        who = "";
        offset = 0;
      }
      draw();
      scrollTo(0, from === "post" ? top : 0);
      if (from !== "post") auto();
      return;
    }
    if (k === "full") return full();
    if (k === "photo") {
      const all = current.images;
      return (from.outerHTML =
        n === "0" ? photo(all[0]) : all.slice(1).map(photo).join(""));
    }
    if (k === "save") {
      saved = kept()
        ? saved.filter((s) => s.id !== current.id)
        : [current, ...saved].slice(0, 100);
      save("x.saved", saved);
      return (from.textContent = kept() ? "Saved ✓" : "Save");
    }
    if (k === "accounts") return accounts();
    if (k === "group") {
      group = n;
      return accounts();
    }
    if (k === "remove") {
      groups = { ...groups, [group]: groups[group].filter((a) => a !== n) };
      save("x.groups", groups);
      return accounts();
    }
    if (k === "ungroup") {
      groups = { ...groups };
      delete groups[group];
      if (tab === group) tab = "";
      save("x.groups", groups);
      return accounts();
    }
    if (k === "scores" || k === "replies") return flip(k);
    if (k === "more" || k === "prev") {
      offset = Math.max(0, offset + (k === "more" ? size : -size));
      draw();
      return scrollTo(0, 0);
    }
    if (k === "wide") {
      wide = !wide;
      return draw();
    }
    if (k === "who") {
      halt();
      view = "";
      who = n;
    }
    if (k === "tab") {
      tab = n;
      wide = mode === "Data Saver";
    }
    offset = 0;
    draw();
    scrollTo(0, 0);
    auto();
  };
  draw();
  if (get("key", ""))
    if (mode !== "Data Saver") refresh();
    else say(since());
  return () => {
    live = false;
    halt();
    clearTimeout(sleeping);
    if (wake) wake();
    ctrl.abort();
    removeEventListener("message", heard);
    document.removeEventListener("visibilitychange", hide);
    main.removeEventListener("error", broken, true);
  };
}
