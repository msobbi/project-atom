import { $, main, get, save, mode, btn, page, link, esc } from "./atom.js";
import { topics, sources } from "./sources.js";
export function open() {
  let cache = get("cache", {}),
    saved = get("saved", []),
    read = get("read", []),
    filter = "All",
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
    if (filter !== lastFilter) {
      lastFilter = filter;
      $("#filters").innerHTML = ["All", "Saved", ...fav]
        .map((t) => btn(t, "filter:" + t, t === filter))
        .join("");
    }
    let all =
      filter === "Saved"
        ? saved
        : ids
            .filter((i) => filter === "All" || topics[topic(i)] === filter)
            .reduce((a, i) => a.concat(cache[i] ? cache[i].items : []), []);
    rows = Array.from(new Map(all.map((a) => [a.url, a])).values())
      .filter((a) => a.title.toLowerCase().includes(q))
      .sort((a, b) => b.date - a.date);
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
            btn(
              saved.some((s) => s.url === a.url) ? "Unsave" : "Save",
              "save:" + i,
            ) +
            btn(
              read.includes(a.url) ? "Mark unread" : "Mark read",
              "read:" + i,
            ) +
            (/^https:\/\/www\.(theguardian\.com|bbc\.(co\.uk|com))\//.test(
              a.url,
            )
              ? link("Original ↗", a.url)
              : "") +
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
      if (!busy) access.elements[0].focus();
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
    let pending = ids.filter(
      (i) => force || !cache[i] || Date.now() - cache[i].time > 900000,
    );
    const total = pending.length;
    async function next() {
      while (live && pending.length && !bad && navigator.onLine) {
        // Four feeds per trip. Mobile latency costs more than the text itself.
        let group = pending.splice(0, 4),
          one = new AbortController(),
          stop = () => one.abort(),
          timer = setTimeout(stop, 25000),
          first = !done;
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
          if (first) draw();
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
        : !ids.length
          ? "Select matching topics and publications in Settings."
          : failed
            ? failed +
              " feeds unavailable. Showing available and cached stories."
            : "Showing cached headlines • " + ids.length + " selected feeds";
    if (done > failed) {
      save("cache", cache);
      fresh = false;
      draw();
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
    if (k === "filter") {
      filter = n;
      offset = 0;
    }
    if (k === "more" || k === "prev") {
      offset = Math.max(0, offset + (k === "more" ? limit : -limit));
      draw();
      $("#stories").scrollIntoView();
      return;
    }
    if (k === "save") {
      if (saved.length >= 100 && !saved.some((s) => s.url === row.url)) {
        info.textContent =
          "Remove a bookmark to save another story (100 maximum).";
        return;
      }
      saved = saved.some((s) => s.url === row.url)
        ? saved.filter((s) => s.url !== row.url)
        : [row, ...saved].slice(0, 100);
      save("saved", saved);
      if (filter !== "Saved") {
        e.target.textContent = saved.some((s) => s.url === row.url)
          ? "Unsave"
          : "Save";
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
