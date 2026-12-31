// Read-only Reddit, drawn by Atom. The Worker fetches public feeds through
// Open RSS, so there is no Reddit sign-in, script or frame here. This file is
// loaded only when Reddit is opened. Atom's own helpers are handed to it.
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
const sorts = { hot: "Hot", new: "New", top: "Top today" },
  gap = 1500;
// Kept while Atom is open, so leaving and returning cannot skip a wait.
let hold = 0,
  last = 0;
const talk = new Map();
export function open(atom, library, starters) {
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
    }, starters);
  }
  feed();
  return () => stop();
}
function read(toLibrary, starters) {
  const names = get("list.reddit", starters)
    .map((raw) => item("reddit", raw))
    .filter((o) => o && o.community)
    .map((o) => o.label.slice(2));
  let cache = get("reddit", {}),
    sort = get("reddit.sort", "hot"),
    tab = "",
    offset = 0,
    rows = [],
    current,
    live = true,
    busy = false,
    again = false,
    // Data Saver waits to be asked, so Refresh stays in view.
    wide = mode === "Data Saver",
    sleeping,
    wake,
    top = 0;
  if (!sorts[sort]) sort = "hot";
  const ctrl = new AbortController(),
    size = { Balanced: 20, Performance: 10 }[mode] || 8;
  const id = (r) => r.toLowerCase() + "/" + sort;
  const shown = () => (tab ? [tab] : names);
  const kept = (r) => (cache[id(r)] || { posts: [] }).posts;
  main.innerHTML =
    '<div id="tabs" class="bar"></div><div id="options" class="quiet" hidden></div>' +
    gate("Reddit") +
    '<div id="posts"></div>';
  const info = $("#info"),
    access = $("#access");
  const lock = (on) => (access.hidden = !on);
  // Said aloud only when there is nothing to read yet, or something is wrong.
  const say = (text, ok) => {
    info.textContent = text;
    info.className = ok ? "ok" : "";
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
  const note = (p) => "r/" + p.r + " · " + ago(p.date);
  function collect() {
    const lists = shown().map(kept);
    if (sort === "new")
      return lists
        .reduce((a, b) => a.concat(b), [])
        .sort((a, b) => b.date - a.date);
    // Take turns, so one busy community cannot fill the feed.
    const mixed = [];
    for (let i = 0; i < 20; i++)
      for (const l of lists) if (l[i]) mixed.push(l[i]);
    return mixed;
  }
  function draw() {
    if (current) return;
    const tabs = { All: "tab:" };
    for (const r of names) tabs[r] = "tab:" + r;
    $("#tabs").innerHTML = bar(tabs, tab || "All");
    $("#options").hidden = !wide;
    $("#options").innerHTML =
      Object.keys(sorts)
        .map((s) => btn(sorts[s], "sort:" + s, s === sort))
        .join("") +
      btn("Refresh", "refresh") +
      btn("Edit communities", "library") +
      link("Posts by Open RSS ↗", "https://openrss.org/");
    rows = collect();
    if (offset >= rows.length) offset = 0;
    const end = Math.min(rows.length, offset + size);
    $("#posts").innerHTML = rows.length
      ? rows
          .slice(offset, end)
          .map((p, i) => line("open:" + (offset + i), p.title, note(p)))
          .join("") + pager(offset, end, rows.length)
      : names.length
        ? ""
        : "<p>Add a community to start your feed.</p>";
  }
  const photo = (p) =>
    '<img alt="" decoding="async" referrerpolicy="no-referrer" src="' +
    esc(p.image) +
    '">';
  function show(p) {
    if (!current) top = scrollY;
    current = p;
    $("#tabs").innerHTML = back;
    $("#options").hidden = true;
    $("#posts").innerHTML = story(
      p.title,
      note(p) + " · " + p.by,
      (p.image
        ? mode === "Data Saver"
          ? btn("Show photo", "photo")
          : photo(p)
        : "") + (p.text ? "<p>" + esc(p.text) + "</p>" : ""),
      btn("Comments", "comments") +
        (p.out ? link("Article ↗", p.out) : "") +
        link(
          "Reddit ↗",
          "https://www.reddit.com/r/" +
            p.r +
            "/comments/" +
            p.id +
            "/" +
            p.slug +
            "/",
        ),
    );
    $(".story").insertAdjacentHTML(
      "beforeend",
      '<div id="comments" role="status"></div>',
    );
    scrollTo(0, 0);
  }
  // One image is in the page at a time. Its failure is said, not left broken.
  function broken(e) {
    if (e.target.tagName === "IMG")
      e.target.outerHTML = "<small>Photo unavailable here.</small>";
  }
  main.addEventListener("error", broken, true);
  const pause = (ms) =>
    new Promise((done) => {
      wake = done;
      sleeping = setTimeout(done, ms);
    });
  // Every request to the Worker passes here, spaced as Open RSS asks.
  async function ask(query) {
    const wait = last + gap - Date.now();
    if (wait > 0) await pause(wait);
    if (!live) throw 0;
    last = Date.now();
    const one = new AbortController(),
      halt = () => one.abort(),
      timer = setTimeout(halt, 25000);
    ctrl.signal.addEventListener("abort", halt);
    try {
      const r = await fetch("/reddit?" + query, {
        headers: { "X-Atom-Key": get("key", "") },
        signal: one.signal,
      });
      const body = r.status === 403 ? {} : await r.json();
      if (r.status === 429) hold = Date.now() + body.wait * 1000;
      return { status: r.status, body };
    } finally {
      clearTimeout(timer);
      ctrl.signal.removeEventListener("abort", halt);
    }
  }
  function keep(r, posts, wait) {
    cache[id(r)] = { until: Date.now() + wait * 1000, time: Date.now(), posts };
    const newest = Object.keys(cache)
      .sort((a, b) => cache[b].time - cache[a].time)
      .slice(0, 15);
    cache = Object.fromEntries(newest.map((k) => [k, cache[k]]));
  }
  async function refresh() {
    if (!get("key", "")) return lock(true);
    if (busy) return (again = true);
    if (!navigator.onLine) return say("Offline · Showing saved posts.");
    const due = () =>
      shown().filter((r) => !cache[id(r)] || cache[id(r)].until <= Date.now());
    const tries = {};
    let failed = 0,
      denied = false,
      queue = due();
    busy = true;
    while (live && queue.length && !denied && !again && hold <= Date.now()) {
      const r = queue.shift();
      say("Loading r/" + r + "…", rows.length);
      let wait = 900;
      try {
        const key = id(r),
          { status, body } = await ask("r=" + r + "&sort=" + sort);
        if (!live) return;
        if (key !== id(r)) continue;
        if (status === 403) denied = true;
        else if (status === 200 && body.preparing) {
          // Open RSS builds a feed on its first request. Look again shortly.
          if ((tries[r] = (tries[r] || 0) + 1) < 6) {
            queue.push(r);
            if (queue.length === 1) await pause(4000);
            continue;
          }
          failed++;
          keep(r, kept(r), wait);
        } else if (status === 200) {
          keep(r, body.posts, body.posts.length ? body.wait : wait);
          save("reddit", cache);
          draw();
        } else if (status === 429) break;
        else {
          failed++;
          keep(r, kept(r), status === 404 ? 86400 : wait);
        }
      } catch (e) {
        if (!live) return;
        failed++;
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
    draw();
    const slow = hold > Date.now();
    say(
      slow
        ? "The feed service is busy. Showing saved posts. Try again later."
        : failed
          ? "Showing saved posts · " + failed + " unavailable now."
          : "Updated",
      !slow && !failed && rows.length,
    );
  }
  async function comments() {
    const p = current,
      box = $("#comments"),
      had = talk.get(p.id);
    const list = (all) =>
      (box.innerHTML = all.length
        ? all
            .map(
              (c) =>
                "<p>" +
                esc(c.text) +
                "<br><small>" +
                esc(c.by + " · " + ago(c.date)) +
                "</small></p>",
            )
            .join("")
        : "<small>No comments available here yet.</small>");
    if (had && had.until > Date.now()) return list(had.all);
    box.innerHTML = "<small>Loading comments…</small>";
    const fail = () => {
      if (live && current === p)
        box.innerHTML =
          "<small>Comments are unavailable now. Try Reddit ↗.</small>";
    };
    try {
      for (let i = 0; i < 5; i++) {
        if (hold > Date.now() || !navigator.onLine) break;
        const { status, body } = await ask(
          "r=" + p.r + "&id=" + p.id + "&slug=" + encodeURIComponent(p.slug),
        );
        if (!live || current !== p) return;
        if (status !== 200) break;
        if (body.preparing) {
          await pause(4000);
          if (!live || current !== p) return;
          continue;
        }
        if (talk.size > 20) talk.clear();
        talk.set(p.id, {
          until: Date.now() + Math.max(900, body.wait) * 1000,
          all: body.comments,
        });
        return list(body.comments);
      }
      fail();
    } catch (e) {
      fail();
    }
  }
  main.onclick = (e) => {
    const from = e.target.closest("[data-act]");
    if (!from) return;
    const [k, n] = from.dataset.act.split(":");
    if (k === "library") return toLibrary();
    if (k === "refresh") return refresh();
    if (k === "open") return show(rows[+n]);
    if (k === "back") {
      current = null;
      draw();
      return scrollTo(0, top);
    }
    if (k === "comments") return comments();
    if (k === "photo") return (from.outerHTML = photo(current));
    if (k === "more" || k === "prev") {
      offset = Math.max(0, offset + (k === "more" ? size : -size));
      draw();
      return scrollTo(0, 0);
    }
    if (k === "wide") {
      wide = !wide;
      return draw();
    }
    if (k === "tab") tab = n;
    if (k === "sort") save("reddit.sort", (sort = n));
    offset = 0;
    wide = mode === "Data Saver";
    draw();
    if (mode !== "Data Saver") refresh();
  };
  draw();
  if (get("key", "") && mode !== "Data Saver") refresh();
  return () => {
    live = false;
    clearTimeout(sleeping);
    if (wake) wake();
    ctrl.abort();
    main.removeEventListener("error", broken, true);
  };
}
