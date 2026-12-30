import { $, main, get, save, mode, btn, page, link, esc } from "./atom.js";
import { topics, sources } from "./sources.js";
export function open() {
  let cache = get("cache", {}),
    saved = get("saved", []),
    read = get("read", []),
    filter = "Today",
    wide = false,
    again = false,
    q = "",
    limit = mode === "Balanced" ? 20 : mode === "Performance" ? 10 : 8,
    offset = 0,
    searchTimer,
    rows = [],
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
  function front() {
    const size = Math.ceil(limit / 4),
      used = new Set();
    rows = [];
    return (
      '<div class="panels" style="margin-top:14px">' +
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
          return (
            '<section><div class="row"><h2 style="margin:0 auto 0 0">' +
            esc(name) +
            "</h2>" +
            btn("More", "filter:" + name) +
            "</div>" +
            (found
              .slice(0, size)
              .map((a) => {
                used.add(a.url);
                const i = rows.push(a) - 1;
                return (
                  '<div class="entry"><details><summary><span style="color:#f5f8ff">' +
                  esc(a.title) +
                  "</span><br><small>" +
                  esc(a.source) +
                  " · " +
                  dates.format(a.date) +
                  "</small></summary>" +
                  esc(a.summary) +
                  '<div class="row">' +
                  btn(has(a) ? "Unsave" : "Save", "save:" + i) +
                  (trusted.test(a.url) ? link("Original ↗", a.url) : "") +
                  "</div></details></div>"
                );
              })
              .join("") || "<p>No stories yet.</p>") +
            "</section>"
          );
        })
        .join("") +
      "</div>"
    );
  }
  main.innerHTML =
    page("Atom News") +
    '<div class="row"><input id="query" placeholder="Search cached headlines" aria-label="Search cached headlines">' +
    btn("Refresh", "refresh") +
    link("Manage sources", "#settings") +
    '</div><div id="filters" class="row"></div><form id="access" class="row"><input type="password" required autocomplete="off" maxlength="50" placeholder="Private news access code"><button>Unlock news</button></form><small id="info" role="status"></small><div id="stories"></div>';
  let access = $("#access"),
    info = $("#info");
  access.hidden = !!get("key", "");
  access.style.display = access.hidden ? "none" : "flex";
  access.onsubmit = (e) => {
    e.preventDefault();
    save("key", access.elements[0].value.trim());
    access.elements[0].value = "";
    refresh(true);
  };
  const dates = new Intl.DateTimeFormat("en-AU", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
  let lastFilter;
  function draw() {
    clearTimeout(searchTimer);
    if (filter + wide !== lastFilter) {
      lastFilter = filter + wide;
      const short = ["Today", ...Object.keys(extra), "Saved"],
        rest = ["All", ...fav.filter((t) => !short.includes(t))];
      $("#filters").innerHTML =
        short
          .concat(wide || rest.includes(filter) ? rest : [])
          .map((t) => btn(t, "filter:" + t, t === filter))
          .join("") +
        (rest.includes(filter)
          ? ""
          : btn(wide ? "Fewer topics" : "More topics", "wide"));
    }
    if (filter === "Today" && !q) {
      offset = 0;
      $("#stories").innerHTML = front();
      return;
    }
    rows = (filter === "Saved" ? saved : collect(need())).filter((a) =>
      a.title.toLowerCase().includes(q),
    );
    offset = Math.min(
      offset,
      Math.max(0, Math.floor((rows.length - 1) / limit) * limit),
    );
    $("#stories").innerHTML =
      rows
        .slice(offset, offset + limit)
        .map(
          (a, i) =>
            '<article class="' +
            (read.includes(a.url) ? "read" : "") +
            '"><small>' +
            esc(a.source) +
            " · " +
            dates.format(a.date) +
            "</small><h2>" +
            esc(a.title) +
            "</h2>" +
            (a.summary
              ? "<details><summary>Summary</summary>" +
                esc(a.summary) +
                "</details>"
              : "") +
            '<div class="row">' +
            btn(has(a) ? "Unsave" : "Save", "save:" + i) +
            btn(
              read.includes(a.url) ? "Mark unread" : "Mark read",
              "read:" + i,
            ) +
            (trusted.test(a.url) ? link("Original ↗", a.url) : "") +
            "</div></article>",
        )
        .join("") +
      (rows.length
        ? '<div class="row">' +
          (offset ? btn("Previous", "prev") : "") +
          (offset + 1) +
          "–" +
          Math.min(rows.length, offset + limit) +
          " of " +
          rows.length +
          (rows.length > offset + limit ? btn("Next", "more") : "") +
          "</div>"
        : "<p>No matching headlines yet.</p>");
  }
  async function refresh(force) {
    if (busy || !get("key", "")) {
      if (busy) again = true;
      else if (force) access.elements[0].focus();
      return;
    }
    if (!navigator.onLine) {
      info.textContent =
        "Offline · Showing cached stories. Refresh when connected.";
      return;
    }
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
        info.textContent = "Updating feeds… " + done + " / " + total;
        try {
          let r = await fetch(
            "/feeds?i=" + group + (mode === "Data Saver" ? "&small=1" : ""),
            { headers: { "X-Atom-Key": get("key", "") }, signal: one.signal },
          );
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
          // Show each batch as it lands, unless a summary is being read.
          if (!$("#stories details[open]")) draw();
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
    access.style.display = bad ? "flex" : "none";
    if (bad) save("key", "");
    info.textContent = !navigator.onLine
      ? "Offline · Showing cached stories. Refresh when connected."
      : bad
        ? "Check your news access code."
        : !need().length && filter !== "Saved"
          ? "Select matching topics and publications in Settings."
          : failed
            ? failed +
              " feeds unavailable. Showing available and cached stories."
            : "Showing cached headlines • " + need().length + " feeds";
    if (done > failed) {
      save("cache", cache);
      fresh = false;
      if (!$("#stories details[open]")) draw();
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
    let a = e.target.dataset.act;
    if (!a) return;
    let [k, n] = a.split(":"),
      row = rows[offset + Number(n)];
    if (k === "refresh") return refresh(true);
    if (k === "wide") wide = !wide;
    if (k === "filter") {
      filter = n;
      offset = 0;
      draw();
      if (mode !== "Data Saver" && n !== "Saved") refresh(false);
      return;
    }
    if (k === "more" || k === "prev") {
      offset = Math.max(0, offset + (k === "more" ? limit : -limit));
      draw();
      $("#stories").scrollIntoView();
      return;
    }
    if (k === "save") {
      if (saved.length >= 100 && !has(row)) {
        info.textContent =
          "Remove a bookmark to save another story (100 maximum).";
        return;
      }
      saved = has(row)
        ? saved.filter((s) => s.url !== row.url)
        : [row, ...saved].slice(0, 100);
      save("saved", saved);
      if (filter !== "Saved") {
        e.target.textContent = has(row) ? "Unsave" : "Save";
        return;
      }
    }
    if (k === "read") {
      read = read.includes(row.url)
        ? read.filter((s) => s !== row.url)
        : [row.url, ...read].slice(0, 500);
      save("read", read);
      e.target.textContent = read.includes(row.url)
        ? "Mark unread"
        : "Mark read";
      e.target
        .closest("article")
        .classList.toggle("read", read.includes(row.url));
      return;
    }
    draw();
  };
  draw();
  if (mode !== "Data Saver" && get("key", "")) refresh(false);
  return () => {
    live = false;
    clearTimeout(searchTimer);
    ctrl.abort();
    if (fresh) save("cache", cache);
  };
}
