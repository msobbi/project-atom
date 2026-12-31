import { $, main, get, save, mode, btn, link, esc } from "./atom.js";
import { gate, ago, bar, back, line, pager, story } from "./list.js";
import { topics, sources } from "./sources.js";
export function open() {
  let cache = get("cache", {}),
    saved = get("saved", []),
    read = get("read", []),
    filter = "Today",
    saver = mode === "Data Saver",
    // Data Saver waits to be asked, so Refresh stays in view.
    wide = saver,
    again = false,
    q = "",
    limit = mode === "Balanced" ? 20 : mode === "Performance" ? 10 : 8,
    offset = 0,
    searchTimer,
    rows = [],
    current,
    top = 0,
    live = true,
    busy = false,
    fresh = false,
    ctrl = new AbortController();
  let fav = get("topics", topics),
    pub = get("sources", sources);
  let ids = topics
    .map((_, i) => i)
    .concat([10, 11, 12])
    .filter(
      (i) =>
        fav.includes(topics[topic(i)]) && pub.includes(sources[+(i >= 10)]),
    );
  function topic(i) {
    return i < 10 ? i : [4, 8, 9][i - 10];
  }
  // Feed numbers match the Worker. These do not depend on topic settings.
  const sections = {
      "Breaking & latest": [13, 14],
      Melbourne: [15, 16],
      Sydney: [17, 18],
      Technology: [19, 20, 21, 22],
    },
    // Personal topics. Fetched only when opened.
    extra = {
      ...sections,
      Soccer: [23, 24],
      PSG: [25],
      Apple: [21, 26],
      Movies: [27, 28],
      Tesla: [29, 30],
    },
    leads = {
      "Breaking & latest": /^(breaking|live)\b|\blive (updates|blog)\b/i,
      Melbourne: /\b(melbourne|victorian?s?|geelong|yarra|st kilda)\b/i,
      Sydney: /\b(sydney|nsw|new south wales|bondi|parramatta)\b/i,
    },
    today = Object.values(sections).reduce((a, b) => a.concat(b)),
    trusted =
      /^https:\/\/(www\.(theguardian\.com|bbc\.(co\.uk|com)|abc\.net\.au|theage\.com\.au|smh\.com\.au|wired\.com|macrumors\.com|slashfilm\.com|teslarati\.com)|arstechnica\.com|techcrunch\.com|9to5mac\.com|psgtalk\.com|variety\.com|thedriven\.io)\//;
  // Only the feeds behind the current view are fetched.
  function need(f = filter) {
    if (f === "Saved") return [];
    if (f === "Today") return today;
    const own = ids.filter((i) => f === "All" || topics[topic(i)] === f);
    return (extra[f] || (f === "All" ? today : [])).concat(own);
  }
  const collect = (feeds) =>
    Array.from(
      new Map(
        feeds
          .reduce((a, i) => a.concat(cache[i] ? cache[i].items : []), [])
          .map((a) => [a.url, a]),
      ).values(),
    ).sort((a, b) => b.date - a.date);
  const has = (row) => saved.some((s) => s.url === row.url);
  const row = (a, i) =>
    line(
      "open:" + i,
      a.title,
      a.source + " · " + ago(a.date),
      read.includes(a.url),
    );
  function front() {
    const used = new Set();
    rows = [];
    return (
      '<div class="today">' +
      Object.entries(sections)
        .map(([name, feeds]) => {
          let found = collect(feeds).filter((a) => !used.has(a.url));
          const count = {};
          if (name === "Technology")
            // One busy site must not fill the section.
            found = found.filter(
              (a) => (count[a.source] = (count[a.source] || 0) + 1) < 3,
            );
          // Lead with what the section is about, then by time.
          const lead = (a) =>
            leads[name] &&
            Date.now() - a.date < 129600000 &&
            leads[name].test(a.title + " " + a.summary);
          found = found.filter(lead).concat(found.filter((a) => !lead(a)));
          if (!found.length) return "";
          return (
            "<section><h2>" +
            btn(name, "filter:" + name) +
            "</h2>" +
            found
              .slice(0, 3)
              .map((a) => {
                used.add(a.url);
                return row(a, rows.push(a) - 1);
              })
              .join("") +
            "</section>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  main.innerHTML =
    '<div id="filters" class="bar"></div><div id="options" class="quiet" hidden><input id="query" placeholder="Search"><div id="topics"></div>' +
    btn("Refresh", "refresh") +
    link("Sources", "#settings") +
    "</div>" +
    gate("News") +
    '<div id="stories"></div>';
  const offline = "Offline · Showing cached stories. Refresh when connected.";
  let access = $("#access"),
    info = $("#info");
  access.hidden = !!get("key", "");
  access.onsubmit = (e) => {
    e.preventDefault();
    save("key", access.elements[0].value.trim());
    access.elements[0].value = "";
    refresh(true);
  };
  // Said aloud only when there is nothing to read yet, or something is wrong.
  function say(text, ok) {
    info.textContent = text;
    info.className = ok ? "ok" : "";
  }
  let lastFilter;
  function draw() {
    clearTimeout(searchTimer);
    if (current) return;
    if (filter + wide !== lastFilter) {
      lastFilter = filter + wide;
      const short = ["Today", ...Object.keys(extra).slice(1)],
        rest = ["Saved", "All", ...fav.filter((t) => !short.includes(t))],
        names = {};
      for (const t of short.concat(short.includes(filter) ? [] : filter))
        names[t] = "filter:" + t;
      $("#filters").innerHTML = bar(names, filter);
      $("#options").hidden = !wide;
      // A hidden search must not keep filtering.
      if (!wide) $("#query").value = q = "";
      $("#topics").innerHTML = rest
        .map((t) => btn(t, "filter:" + t, t === filter))
        .join("");
    }
    if (filter === "Today" && !q) {
      offset = 0;
      $("#stories").innerHTML = front();
      return;
    }
    rows = (filter === "Saved" ? saved : collect(need())).filter((a) =>
      a.title.toLowerCase().includes(q),
    );
    if (offset >= rows.length) offset = 0;
    const end = Math.min(rows.length, offset + limit);
    $("#stories").innerHTML = rows.length
      ? rows
          .slice(offset, end)
          .map((a, i) => row(a, offset + i))
          .join("") + pager(offset, end, rows.length)
      : "<p>" +
        (filter === "Saved" ? "Nothing saved yet." : "No stories.") +
        "</p>";
  }
  function show(a) {
    if (!current) top = scrollY;
    current = a;
    if (!read.includes(a.url))
      save("read", (read = [a.url, ...read].slice(0, 500)));
    lastFilter = 0;
    $("#filters").innerHTML = back;
    $("#options").hidden = true;
    $("#stories").innerHTML = story(
      a.title,
      a.source + " · " + ago(a.date),
      a.summary ? "<p>" + esc(a.summary) + "</p>" : "",
      btn(has(a) ? "Saved ✓" : "Save", "save") +
        (trusted.test(a.url) ? link("Full story ↗", a.url) : ""),
    );
    scrollTo(0, 0);
  }
  async function refresh(force) {
    if (busy || !get("key", "")) {
      if (busy) again = true;
      else if (force) access.elements[0].focus();
      return;
    }
    if (!navigator.onLine) return say(offline);
    busy = true;
    let failed = 0,
      bad = false,
      done = 0;
    let pending = need().filter(
      (i) => force || !cache[i] || Date.now() - cache[i].time > 900000,
    );
    const total = pending.length;
    async function next() {
      while (live && pending.length && !bad && navigator.onLine) {
        // Four feeds per trip. Mobile latency costs more than the text itself.
        let group = pending.splice(0, 4),
          one = new AbortController(),
          stop = () => one.abort(),
          timer = setTimeout(stop, 25000);
        ctrl.signal.addEventListener("abort", stop);
        say("Updating feeds… " + done + " / " + total, rows.length);
        try {
          let r = await fetch("/feeds?i=" + group + (saver ? "&small=1" : ""), {
            headers: { "X-Atom-Key": get("key", "") },
            signal: one.signal,
          });
          if (r.status === 403) {
            bad = true;
            break;
          }
          if (!r.ok) throw Error();
          let result = await r.json();
          if (!live) return;
          for (let i of group)
            if (result[i]) {
              cache[i] = { time: Date.now(), items: result[i] };
              fresh = true;
            } else failed++;
          // Show each batch as it lands, unless a story is being read.
          draw();
        } catch (e) {
          failed += group.length;
        } finally {
          clearTimeout(timer);
          ctrl.signal.removeEventListener("abort", stop);
        }
        done += group.length;
      }
    }
    await Promise.all([next(), next()]);
    if (!live) return;
    busy = false;
    access.hidden = !bad;
    if (bad) save("key", "");
    const ok = navigator.onLine && !bad && !failed && need().length;
    say(
      !navigator.onLine
        ? offline
        : bad
          ? "Check your access code."
          : !need().length && filter !== "Saved"
            ? "Select matching topics and publications in Settings."
            : failed
              ? failed + " feeds unavailable. Showing the rest."
              : "Showing cached headlines • " + need().length + " feeds",
      ok || filter === "Saved",
    );
    if (done > failed) {
      save("cache", cache);
      fresh = false;
      draw();
    }
    if (again && !bad) {
      again = false;
      refresh(false);
    }
  }
  main.oninput = (e) => {
    if (e.target.id === "query") {
      q = e.target.value.trim().toLowerCase();
      offset = 0;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(draw, 100);
    }
  };
  main.onclick = (e) => {
    const from = e.target.closest("[data-act]");
    if (!from) return;
    const [k, n] = from.dataset.act.split(":");
    if (k === "open") return show(rows[+n]);
    if (k === "refresh") return refresh(true);
    if (k === "save") {
      if (saved.length >= 100 && !has(current))
        return say("Remove a saved story first. The limit is 100.");
      saved = has(current)
        ? saved.filter((s) => s.url !== current.url)
        : [current, ...saved];
      save("saved", saved);
      from.textContent = has(current) ? "Saved ✓" : "Save";
      return;
    }
    if (k === "back") {
      current = 0;
      draw();
      return scrollTo(0, top);
    }
    if (k === "wide") wide = !wide;
    if (k === "filter") {
      filter = n;
      offset = 0;
      wide = saver;
    }
    if (k === "more") offset += limit;
    if (k === "prev") offset -= limit;
    draw();
    if (k !== "wide") scrollTo(0, 0);
    if (k === "filter" && !saver && n !== "Saved") refresh(false);
  };
  draw();
  if (!saver && get("key", "")) refresh(false);
  return () => {
    live = false;
    clearTimeout(searchTimer);
    ctrl.abort();
    if (fresh) save("cache", cache);
  };
}
