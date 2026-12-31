// Scores, tables and a match centre, drawn by Atom from SportScore's free API.
// The Worker trims every answer. Nothing here is guessed: what SportScore does
// not send is left out or said. Loaded only when Sports is opened, and it asks
// for nothing once it is left. Atom's own helpers are handed to it.
const minute = 6e4,
  hour = 36e5,
  day = 864e5,
  home = "paris-saint-germain";
// To add a sport: its competitions, by SportScore's short names. The third part
// marks a league table. "popular" lets SportScore choose, for tours that change
// their name every week.
const kinds = {
  football: {
    ucl: ["Champions League", "uefa-champions-league", 1],
    fr: ["Ligue 1", "french-ligue-1", 1],
    en: ["Premier League", "english-premier-league", 1],
    es: ["La Liga", "spanish-la-liga", 1],
    de: ["Bundesliga", "bundesliga", 1],
    it: ["Serie A", "italian-serie-a", 1],
    int: [
      "International",
      "fifa-world-cup,uefa-european-championship,afc-asian-cup,conmebol-copa-america,caf-africa-cup-of-nations,uefa-nations-league,fifa-world-cup-qualification-uefa,uefa-european-championship-qualification,international-friendly",
    ],
    uel: ["Europa League", "uefa-europa-league", 1],
    au: ["A-League", "australia-a-league", 1],
    cdf: ["Coupe de France", "coupe-de-france"],
    fa: ["FA Cup", "fa-cup"],
  },
  basketball: {
    nba: ["NBA", "national-basketball-association", 1],
    nbl: ["NBL", "national-basketball-league", 1],
  },
  cricket: { all: ["Cricket", "popular"] },
  tennis: { all: ["Tennis", "popular"] },
};
const usual = ["ucl", "fr", "en", "es", "de", "it", "int"];
const css =
  "#view h2{font-size:16px;font-weight:400;color:#8d8d90;margin:18px 0 8px;letter-spacing:0}" +
  "#view h2 button,.credit a,.plain{background:none;border:0;padding:0;margin:0;color:inherit;font:inherit;min-height:0;text-align:inherit}" +
  ".two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 5vw;align-items:start}" +
  ".match{display:grid;grid-template-columns:76px minmax(0,1fr) auto minmax(0,1fr);gap:0 14px;align-items:center;width:100%;min-height:58px;background:none;border:0;border-top:1px solid #ffffff13;border-radius:0;padding:10px 0;margin:0;text-align:left;font-size:19px;line-height:1.25}" +
  ".match small{color:#8d8d90;font-size:15px}.far .match{grid-template-columns:86px minmax(0,1fr) auto minmax(0,1fr)}.match .r{grid-column:2/5}.match span:first-of-type{text-align:right}" +
  ".match .score{font-weight:500;min-width:44px;text-align:center;white-space:nowrap}" +
  ".live small,.live .score{color:#fff;font-weight:600}" +
  ".big{border:0;grid-template-columns:auto auto 1fr;font-size:27px;font-weight:300}.big small{grid-column:1/4;margin-bottom:6px}.big .score{font-weight:300;min-width:0}" +
  ".days{display:flex;align-items:center;margin:8px -14px 0}.days button{background:none;border:0;margin:0;min-height:56px;min-width:56px;color:#8d8d90}.days b{font-weight:400;font-size:19px}" +
  ".head{text-align:center;margin:1vh 0 2vh}.head div{display:grid;grid-template-columns:1fr auto 1fr;gap:3vw;align-items:center;font-size:30px;font-weight:300}.head div>:first-child{text-align:right}.head div>:last-child{text-align:left}.head b{font-size:58px;font-weight:200;white-space:nowrap}" +
  ".event{display:grid;grid-template-columns:1fr 48px 1fr;gap:12px;padding:9px 0;font-size:18px;line-height:1.3}.event>*{grid-row:1}.event i{grid-column:2;text-align:center;font-style:normal;color:#8d8d90}.event span{grid-column:3}.event.home span{grid-column:1;text-align:right}.event small{display:block;font-size:15px;color:#8d8d90}.event b{font-weight:400;color:#b9b9bc}.event.goal b{font-weight:600;color:#fff}" +
  ".stat{display:grid;grid-template-columns:70px 1fr 70px;text-align:center;padding:9px 0 0;font-size:18px}.stat small{color:#8d8d90;font-size:15px}.stat>:first-child{text-align:left}.stat>:nth-child(3){text-align:right}.stat i{grid-column:1/4;height:3px;margin-top:7px;border-radius:2px}" +
  ".pitch{display:grid;grid-template-columns:1fr 1fr;height:62vh;min-height:400px;border:1px solid #ffffff2e;border-radius:12px;position:relative;margin:8px 0}.pitch:before,.pitch:after{content:'';position:absolute;left:50%;top:0;bottom:0;border-left:1px solid #ffffff2e}.pitch:after{top:50%;bottom:auto;width:110px;height:110px;margin:-55px;border:1px solid #ffffff2e;border-radius:50%}" +
  ".side{display:flex;z-index:1}.side+.side{flex-direction:row-reverse}.side>div{flex:1;display:flex;flex-direction:column;justify-content:space-around;min-width:0}" +
  ".man{text-align:center;font-size:14px;line-height:1.2;overflow-wrap:anywhere}.man b{display:block;width:34px;height:34px;line-height:34px;margin:0 auto 3px;border-radius:50%;background:#eee;color:#111;font-size:15px}.side+.side .man b{background:#3a3a3a;color:#fff}" +
  "#view table{width:100%;border-collapse:collapse;font-size:18px}#view th{font-weight:400;font-size:15px;color:#8d8d90}#view td,#view th{padding:0 6px;height:46px;text-align:right;border-top:1px solid #ffffff13}#view th{border:0;height:32px}#view td:nth-child(2),#view th:nth-child(2){text-align:left;width:50%}#view td:first-child{color:#8d8d90;width:40px}#view tr.mine td{color:#fff;font-weight:600}.plain{min-height:46px;width:100%}.zone{color:#8d8d90;font-size:14px;font-weight:400}" +
  "#view p{font-size:18px}.credit{height:0;margin:0 64px 0 auto;width:max-content;font-size:15px;position:relative;top:calc(-56px - 1vh)}.credit a{color:#8d8d90;display:block;line-height:56px}" +
  "@media(max-width:850px){.two{display:block}.head div{font-size:20px}.head b{font-size:40px}.big{font-size:21px}.credit{height:auto;margin:0;top:0}.man{font-size:11px}.match:not(.big),.far .match{grid-template-columns:62px minmax(0,1fr) auto minmax(0,1fr);gap:0 10px;font-size:17px}}";
// Kept while Atom is open. Today's scores and the first club are also stored,
// so Sports opens with something before the network answers.
const seen = new Map(),
  games = new Map(),
  shown = new Set();
let resume;
export function open(atom) {
  const {
    $,
    main,
    get,
    save,
    mode,
    btn,
    link,
    esc,
    gate,
    ago,
    bar,
    back,
    line,
  } = atom;
  const fresh = { tab: "scores", day: 0 };
  let at = resume || fresh,
    past = (resume && resume.past) || [],
    sport = get("sports.sport", "football"),
    clubs = get("sports.clubs", [{ k: home, n: "Paris Saint Germain" }]),
    chosen = get("sports.chosen", usual),
    hide = get("sports.hide", false),
    hold = get("sports.wait", 0),
    pick = "fr",
    stat = "goals",
    wide = false,
    live = true,
    turn = 0,
    last = "",
    timer,
    stopped = false;
  resume = null;
  if (!kinds[sport]) sport = "football";
  const kept = get("sports.kept", {});
  for (const k in kept) if (!seen.has(k)) seen.set(k, kept[k]);
  const ctrl = new AbortController();
  main.innerHTML =
    '<div id="tabs" class="bar"></div><p class="credit"><a href="https://sportscore.com/" title="Sports data by SportScore">Powered by SportScore</a></p><div id="options" class="quiet" hidden></div>' +
    gate("Sports") +
    '<div id="view"></div><style>' +
    css +
    "</style>";
  const info = $("#info"),
    access = $("#access"),
    view = $("#view");
  const say = (text) => {
    info.textContent = text;
    info.className = text ? "" : "ok";
  };
  // Kickoffs are in Australian time, even if the car's own zone is not set.
  let zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  if (!/^Australia\//.test(zone)) zone = "Australia/Sydney";
  const text = (t, o) =>
    new Date(t).toLocaleString("en-AU", { timeZone: zone, ...o });
  const clock = (t) =>
    text(t, { hour: "numeric", minute: "2-digit", hour12: true });
  const date = (t) =>
    text(t, { weekday: "short", day: "numeric", month: "short" });
  const shift = (t) =>
    Date.parse(
      new Date(t).toLocaleString("en-US", { timeZone: zone }) + " UTC",
    ) -
    Math.floor(t / 1000) * 1000;
  // Midnight there, n days from today. Noon first, so a clock change is safe.
  function midnight(n) {
    const local = Math.floor((Date.now() + shift(Date.now())) / day + n) * day;
    return local - shift(local - shift(local));
  }
  const kind = () => kinds[sport],
    football = () => sport === "football",
    mine = (k) => football() && clubs.some((c) => c.k === k),
    picked = () =>
      Object.keys(kind()).filter((c) => !football() || chosen.includes(c)),
    key = (m) => m.id || m.slug,
    secret = (m) => hide && m.hs != null && !shown.has(key(m));
  // Every answer passes here. An old one stays when a new one cannot be had.
  async function load(name, query, keep, store) {
    name = sport + ":" + name;
    const had = seen.get(name);
    // An incomplete day is worth asking about again sooner.
    if (had && had.body && had.body.failed) keep = Math.min(keep, 2 * minute);
    if (had && had.time + keep > Date.now()) return;
    if (hold > Date.now() || !navigator.onLine) return had && (had.old = true);
    let status = 0,
      body;
    try {
      const r = await fetch("/sports?sport=" + sport + "&" + query, {
        headers: { "X-Atom-Key": get("key", "") },
        signal: ctrl.signal,
      });
      status = r.status;
      if (status !== 403) body = await r.json();
    } catch (e) {}
    if (!live) return;
    if (body && body.wait)
      save("sports.wait", (hold = Date.now() + body.wait * 1000));
    if (status === 200) {
      if (seen.size > 60) seen.clear();
      seen.set(name, { time: Date.now(), body });
      if (store) {
        kept[name] = seen.get(name);
        // Yesterday's list goes when today's arrives.
        for (const k in kept)
          if (k !== name && k.split(":")[1] === store) delete kept[k];
        save("sports.kept", kept);
      }
      return;
    }
    if (status === 403) access.hidden = false;
    if (had) had.old = true;
    else seen.set(name, { time: 0, old: true, none: status === 404 });
  }
  const read = (name) => (seen.get(sport + ":" + name) || {}).body,
    empty = (name) => {
      const e = seen.get(sport + ":" + name);
      return !e
        ? "Loading…"
        : e.none
          ? "SportScore doesn't have this."
          : "Not available right now.";
    };
  const today = (n) => "day:" + midnight(n);
  // What the present view needs: name, question, how long it lasts, stored as.
  function needs() {
    if (at.match) {
      const m = games.get(at.match),
        list = [
          [
            "match:" + at.match,
            "match=" + at.match,
            m.s === "live"
              ? 0.9 * minute
              : m.s === "finished"
                ? hour
                : 5 * minute,
          ],
        ];
      if (at.part === "h2h")
        list.push(["h2h:" + at.match, "h2h=" + m.hk + "," + m.ak, day]);
      return list;
    }
    if (at.team) return [["team:" + at.team, "team=" + at.team, 10 * minute]];
    if (at.tab === "tables") {
      const c = league();
      return !c || hide
        ? []
        : [
            ["table:" + c, "table=" + c, 10 * minute],
            ...(football()
              ? [
                  [
                    "scorers:" + stat + c,
                    "scorers=" + c + "&stat=" + stat,
                    hour,
                  ],
                ]
              : []),
          ];
    }
    const some = (at.tab === "clubs" ? clubs : clubs.slice(0, 1)).map((c) => [
      "team:" + c.k,
      "team=" + c.k,
      10 * minute,
      c === clubs[0] ? "team" : "",
    ]);
    if (at.tab === "clubs") return football() ? some : [];
    const from = midnight(at.day),
      names = picked()
        .map((c) => kind()[c][1])
        .join(",");
    return [
      ...(football() ? some : []),
      ...(names
        ? [
            [
              today(at.day),
              "day=" + names + "&from=" + from + "&to=" + midnight(at.day + 1),
              at.day ? 30 * minute : minute,
              at.day ? "" : "day",
            ],
          ]
        : []),
    ];
  }
  const league = () => {
    const can = tables();
    return (kind()[can.includes(pick) ? pick : can[0]] || [])[1];
  };
  const tables = () => picked().filter((c) => kind()[c][2]);
  function when(m) {
    if (m.s === "upcoming") return clock(m.at);
    if (m.s === "live") return m.min ? m.min + "'" : m.t;
    return m.s === "finished" ? (football() ? "FT" : "Final") : m.t;
  }
  const result = (m) =>
    secret(m)
      ? "–"
      : m.hs == null
        ? "v"
        : esc(m.hs) +
          "–" +
          esc(m.as) +
          (m.pens ? " (" + esc(m.pens) + ")" : "");
  function row(m, label, big) {
    games.set(key(m), m);
    return (
      '<button class="match' +
      (m.s === "live" ? " live" : "") +
      (big ? " big" : "") +
      '" data-act="match:' +
      esc(key(m)) +
      '"><small>' +
      esc(label || when(m)).replace(", ", big ? ", " : "<br>") +
      "</small><span>" +
      esc(m.h) +
      '</span><b class="score">' +
      result(m) +
      "</b><span>" +
      esc(m.a) +
      "</span>" +
      (m.r && !secret(m) ? '<small class="r">' + esc(m.r) + "</small>" : "") +
      "</button>"
    );
  }
  const dated = (m) =>
      date(m.at) + (m.s === "upcoming" ? ", " + clock(m.at) : ""),
    // Rows are narrow: the day first, then the time below it.
    short = (m) =>
      date(m.at).replace(",", "") + dated(m).slice(date(m.at).length);
  // A club's own matches, split by what has happened.
  function split(all) {
    const by = (s) => all.filter((m) => m.s === s);
    return {
      now: by("live"),
      next: by("upcoming").sort((a, b) => a.at - b.at),
      done: by("finished").sort((a, b) => b.at - a.at),
    };
  }
  function clubCard(c) {
    const body = read("team:" + c.k);
    if (!body) return "";
    const { now, next, done } = split(body.matches),
      first = now[0] || next[0];
    return (
      '<div class="club two">' +
      (first
        ? row(
            first,
            (now[0] ? "Now · " + when(first) : "Next · " + dated(first)) +
              " · " +
              first.cn,
            1,
          )
        : "") +
      (done[0]
        ? row(done[0], "Last · " + dated(done[0]) + " · " + done[0].cn, 1)
        : "") +
      "</div>"
    );
  }
  function scores() {
    const list = read(today(at.day)),
      names = { "-1": "Yesterday, ", 0: "Today, ", 1: "Tomorrow, " };
    let html =
      (football() && clubs[0] ? clubCard(clubs[0]) : "") +
      '<div class="days">' +
      btn("‹", "day:" + (at.day - 1)) +
      "<b>" +
      (names[at.day] || "") +
      date(midnight(at.day) + 12 * hour) +
      "</b>" +
      btn("›", "day:" + (at.day + 1)) +
      (at.day ? btn("Today", "day:0") : "") +
      '</div><div id="day" class="two">';
    if (!list) return html + "<p>" + empty(today(at.day)) + "</p></div>";
    const groups = new Map(),
      order = picked().flatMap((c) => kind()[c][1].split(","));
    for (const m of list.matches)
      groups.set(m.c, (groups.get(m.c) || []).concat(m));
    const rank = (c) => (order.includes(c) ? order.indexOf(c) : 99);
    return (
      html +
      ([...groups.keys()]
        .sort((a, b) => rank(a) - rank(b))
        .map(
          (c) =>
            "<div><h2>" +
            esc(groups.get(c)[0].cn) +
            "</h2>" +
            groups
              .get(c)
              // Followed clubs lead their competition.
              .sort(
                (a, b) =>
                  (mine(b.hk) || mine(b.ak)) - (mine(a.hk) || mine(a.ak)) ||
                  a.at - b.at,
              )
              .map((m) => row(m))
              .join("") +
            "</div>",
        )
        .join("") || "<p>No matches in your competitions.</p>") +
      "</div>"
    );
  }
  function standings() {
    const c = league();
    const words = tables();
    if (!c) return "<p>SportScore has no tables here.</p>";
    let html =
      '<div class="quiet">' +
      words
        .map((w) => btn(kind()[w][0], "pick:" + w, kind()[w][1] === c))
        .join("") +
      "</div>";
    if (hide)
      return (
        html +
        "<p>Tables and scorers can give away results.</p>" +
        btn("Show scores", "hide")
      );
    const body = read("table:" + c);
    if (!body) return html + "<p>" + empty("table:" + c) + "</p>";
    let zone;
    const cols = football()
      ? { P: "p", W: "w", D: "d", L: "l", GD: "gd", Pts: "pts" }
      : { W: "w", L: "l", Pct: "pct", GB: "gb" };
    html +=
      '<div class="two"><div>' +
      body.groups
        .map(
          (g) =>
            (g.g ? "<h2>" + esc(g.g) + "</h2>" : "") +
            "<table><thead><tr><th></th><th>Team</th>" +
            Object.keys(cols)
              .map((h) => "<th>" + h + "</th>")
              .join("") +
            "</tr></thead><tbody>" +
            g.rows
              .map((r) => {
                const label =
                  r.z && r.z !== zone
                    ? '<div class="zone">' + esc(r.z) + "</div>"
                    : "";
                zone = r.z;
                return (
                  "<tr" +
                  (mine(r.k) ? ' class="mine"' : "") +
                  "><td>" +
                  r.n +
                  '</td><td><button class="plain" data-act="team:' +
                  esc(r.k) +
                  '">' +
                  esc(r.t) +
                  label +
                  "</button></td>" +
                  Object.values(cols)
                    .map(
                      (k) => "<td>" + esc(r[k] == null ? "–" : r[k]) + "</td>",
                    )
                    .join("") +
                  "</tr>"
                );
              })
              .join("") +
            "</tbody></table>",
        )
        .join("") +
      "</div>";
    if (football()) {
      const top = read("scorers:" + stat + c);
      html +=
        '<div><div class="quiet">' +
        btn("Goals", "stat:goals", stat === "goals") +
        btn("Assists", "stat:assists", stat === "assists") +
        "</div>" +
        (top
          ? "<table><tbody>" +
            top.list
              .map(
                (p, i) =>
                  "<tr><td>" +
                  (i + 1) +
                  "</td><td>" +
                  esc(p.n) +
                  '<div class="zone">' +
                  esc(p.t) +
                  "</div></td><td>" +
                  esc(p.v) +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>"
          : "<p>" + empty("scorers:" + stat + c) + "</p>") +
        "</div>";
    }
    return html + "</div>";
  }
  function following() {
    if (!football()) return "<p>Clubs are for football.</p>";
    const found = at.found;
    return (
      '<form id="find" class="quiet"><input required minlength="2" maxlength="60" aria-label="Find a club" placeholder="Find a club"><button>Find</button></form>' +
      (found
        ? found.length
          ? found.map((t) => line("team:" + esc(t.k), t.n, "")).join("")
          : "<p>No club by that name.</p>"
        : clubs
            .map(
              (c) =>
                '<h2><button data-act="team:' +
                esc(c.k) +
                '">' +
                esc(c.n) +
                " ›</button></h2>" +
                clubCard(c),
            )
            .join("") || "<p>Find a club to follow it.</p>")
    );
  }
  function team() {
    const body = read("team:" + at.team);
    if (!body) return "<p>" + empty("team:" + at.team) + "</p>";
    const { now, next, done } = split(body.matches),
      squad = {};
    for (const p of body.squad)
      (squad[p.p || "Squad"] = squad[p.p || "Squad"] || []).push(p.n);
    const list = (title, all, from) =>
      all.length
        ? "<h2>" + title + "</h2>" + all.slice(0, 6).map(from).join("")
        : "";
    return (
      '<div class="story"><h2 style="font-size:32px;color:#fff">' +
      esc(body.name) +
      "</h2></div>" +
      (football()
        ? '<div class="quiet">' +
          btn(mine(at.team) ? "Following" : "Follow", "follow", mine(at.team)) +
          "</div>"
        : "") +
      '<div class="two far"><div>' +
      list("Fixtures", now.concat(next), (m) =>
        row(m, m.s === "live" ? "" : short(m)),
      ) +
      "</div><div>" +
      list("Results", done, (m) => row(m, short(m))) +
      "</div></div>" +
      Object.keys(squad)
        .map(
          (p) =>
            "<h2>" + esc(p) + "</h2><p>" + esc(squad[p].join(", ")) + "</p>",
        )
        .join("")
    );
  }
  function eleven(side) {
    const lines = ["G", "D", "M", "F"].map((p) =>
      side.xi.filter((m) => m.p === p),
    );
    const odd = side.xi.filter((m) => !/^[GDMF]$/.test(m.p));
    return (
      '<div class="side">' +
      lines
        .concat([odd])
        .filter((l) => l.length)
        .map(
          (l) =>
            "<div>" +
            l
              .map(
                (m) =>
                  '<div class="man"><b>' +
                  esc(m.no == null ? "" : m.no) +
                  "</b>" +
                  esc(m.n.length > 14 ? m.n.split(" ").pop() : m.n) +
                  (m.c ? " (c)" : "") +
                  "</div>",
              )
              .join("") +
            "</div>",
        )
        .join("") +
      "</div>"
    );
  }
  function event(e) {
    const more = e.in
      ? "<b>" + esc(e.in) + "</b><small>for " + esc(e.out || "–") + "</small>"
      : "<b>" +
        esc(e.n || e.k) +
        "</b><small>" +
        esc(e.k + (e.sc ? " · " + e.sc : "")) +
        "</small>";
    return (
      '<div class="event ' +
      (e.side === "home" ? "home" : "") +
      (e.sc ? " goal" : "") +
      '"><i>' +
      esc(e.m == null ? "" : e.m + "'") +
      "</i><span>" +
      more +
      "</span></div>"
    );
  }
  function centre() {
    const base = games.get(at.match),
      full = read("match:" + at.match),
      // Other sports are found by name, which every meeting shares.
      same = full && Math.abs(full.at - base.at) < 2 * hour,
      m = same ? full : base,
      part = at.part || "summary";
    games.set(at.match, m);
    const name = (n, k) =>
      '<button class="plain" data-act="team:' +
      esc(k) +
      '">' +
      esc(n) +
      "</button>";
    let html =
      '<div class="head"><small>' +
      esc([m.cn, m.round].filter(Boolean).join(" · ")) +
      "</small><div>" +
      name(m.h, m.hk) +
      "<b>" +
      result(m) +
      "</b>" +
      name(m.a, m.ak) +
      "</div><small>" +
      esc(
        [
          m.s === "upcoming" ? dated(m) : when(m),
          !secret(m) && m.ht && "Half-time " + m.ht,
          m.venue,
          m.referee && "Referee " + m.referee,
        ]
          .filter(Boolean)
          .join(" · "),
      ) +
      "</small></div>";
    if (secret(m)) return html + btn("Show score", "reveal");
    if (!full) return html + "<p>" + empty("match:" + at.match) + "</p>";
    if (!same)
      return html + "<p>SportScore has no details for this exact game.</p>";
    if (part === "h2h") {
      const h = read("h2h:" + at.match);
      return (
        html +
        (h
          ? "<p>" +
            esc(
              m.h +
                " " +
                h.one +
                " · Draws " +
                h.draws +
                " · " +
                m.a +
                " " +
                h.two,
            ) +
            "</p>" +
            '<div class="far">' +
            h.matches
              .filter((g) => key(g) !== at.match)
              .map((g) =>
                row(
                  g,
                  text(g.at, {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  }),
                ),
              )
              .join("") +
            "</div>"
          : "<p>" + empty("h2h:" + at.match) + "</p>")
      );
    }
    if (part === "lineups") {
      const l = m.lineups;
      if (!l || !(l.h.xi.length || l.a.xi.length))
        return html + "<p>No line-ups yet.</p>";
      const bench = (s) =>
        s.subs.length
          ? "<p><small>Bench</small><br>" +
            esc(s.subs.map((p) => p.no + " " + p.n).join(", ")) +
            "</p>"
          : "";
      return (
        html +
        '<div class="two"><h2>' +
        esc(m.h + " " + l.h.f) +
        '</h2><h2 style="text-align:right">' +
        esc(m.a + " " + l.a.f) +
        '</h2></div><div class="pitch">' +
        eleven(l.h) +
        eleven(l.a) +
        "</div><small>" +
        (l.sure ? "" : "Not confirmed yet. ") +
        "Shown by line. SportScore doesn't give each player's exact spot.</small>" +
        '<div class="two">' +
        "<div>" +
        bench(l.h) +
        "</div><div>" +
        bench(l.a) +
        "</div></div>"
      );
    }
    if (part === "talk")
      return (
        html +
        (at.talk
          ? at.talk.length
            ? at.talk
                .map((p, i) =>
                  line("talk:" + i, p.title, "r/" + p.r + " · " + ago(p.date)),
                )
                .join("")
            : "<p>No posts about this match right now.</p>"
          : "<p>" + (at.quiet || "Loading…") + "</p>")
      );
    const bars = m.stats
      .map(
        (s) =>
          '<div class="stat"><b>' +
          esc(s.h) +
          "</b><small>" +
          esc(s.l) +
          "</small><b>" +
          esc(s.a) +
          '</b><i style="background:linear-gradient(90deg,#fff ' +
          +s.p +
          "%,#ffffff2b " +
          +s.p +
          '%)"></i></div>',
      )
      .join("");
    const periods = (m.periods || [])
      .map(
        (s) =>
          '<div class="stat"><b>' +
          esc(s.h) +
          "</b><small>" +
          esc(s.l) +
          "</small><b>" +
          esc(s.a) +
          "</b></div>",
      )
      .join("");
    const left = m.events.map(event).join("") + periods;
    return (
      html +
      (m.r ? "<p>" + esc(m.r) + "</p>" : "") +
      (left || bars
        ? '<div class="two"><div>' +
          (left || "<p>No events listed.</p>") +
          "</div><div>" +
          (bars || "<p>No statistics for this match.</p>") +
          "</div></div>"
        : "<p>" +
          (m.s === "upcoming"
            ? "Not started. Line-ups usually come about an hour before kickoff."
            : "SportScore has no events or statistics for this match.") +
          "</p>")
    );
  }
  function editor() {
    return (
      "<h2>Competitions</h2>" +
      Object.keys(kinds.football)
        .map((c) =>
          line(
            "choose:" + c,
            kinds.football[c][0],
            chosen.includes(c) ? "Shown" : "Hidden",
            !chosen.includes(c),
          ),
        )
        .join("")
    );
  }
  function draw() {
    const deep = at.match || at.team || at.edit;
    $("#tabs").innerHTML = deep
      ? back +
        "<div>" +
        (at.match && football()
          ? Object.entries({
              summary: "Summary",
              lineups: "Line-ups",
              h2h: "Head to head",
              talk: "Discussion",
            })
              .map(([k, n]) =>
                btn(n, "part:" + k, k === (at.part || "summary")),
              )
              .join("")
          : "") +
        "</div>"
      : bar(
          { Scores: "tab:scores", Tables: "tab:tables", Clubs: "tab:clubs" },
          { scores: "Scores", tables: "Tables", clubs: "Clubs" }[at.tab],
        );
    const options = $("#options");
    options.hidden = !wide || !!deep;
    options.innerHTML =
      Object.keys(kinds)
        .map((k) =>
          btn(k[0].toUpperCase() + k.slice(1), "sport:" + k, k === sport),
        )
        .join("") +
      btn(hide ? "Show scores" : "Hide scores", "hide") +
      (football() ? btn("Competitions", "edit") : "") +
      btn("Refresh", "refresh");
    const html = at.edit
      ? editor()
      : at.match
        ? centre()
        : at.team
          ? team()
          : at.tab === "tables"
            ? standings()
            : at.tab === "clubs"
              ? following()
              : scores();
    // An unchanged score must not cost a redraw.
    if (html !== last) view.innerHTML = last = html;
  }
  function trouble(list) {
    const old = list
        .map(([n]) => seen.get(sport + ":" + n))
        .filter((e) => e && e.old),
      times = old.filter((e) => e.body).map((e) => e.time);
    const slow = hold > Date.now();
    const part =
      !at.match && !at.team && at.tab === "scores" && read(today(at.day));
    say(
      old.length || slow
        ? (navigator.onLine
            ? slow
              ? "SportScore asked Atom to wait. "
              : ""
            : "Offline. ") +
            (times.length
              ? "Showing saved scores, last updated " +
                clock(Math.min(...times)) +
                ". "
              : "") +
            (slow ? "Try again after " + clock(hold) + "." : "")
        : part && part.failed
          ? "Some competitions did not answer."
          : "",
    );
  }
  // Loads what is on screen, drawing each part as it arrives.
  async function update() {
    const mark = ++turn,
      list = at.edit ? [] : needs();
    draw();
    if (!get("key", "")) {
      access.hidden = false;
      return say("Enter your access code. It is the same one as News.");
    }
    await Promise.all(
      list.map((n) =>
        load(...n).then(() => live && mark === turn && (draw(), trouble(list))),
      ),
    );
    if (!live || mark !== turn) return;
    if (!list.length) say("");
    if (at.match && at.part === "talk" && !at.talk) talk();
    plan();
  }
  // Only a match that is on, or due, is worth asking about again.
  const on = (m) =>
    m.s === "live" ||
    (m.s === "upcoming" && m.at < Date.now() && m.at > Date.now() - 3 * hour);
  function plan() {
    clearTimeout(timer);
    if (stopped || mode === "Data Saver" || at.edit) return;
    const list = read(today(at.day));
    if (
      at.match
        ? on(games.get(at.match))
        : at.tab === "scores" && !at.team && list && list.matches.some(on)
    )
      timer = setTimeout(poll, Math.max(minute, hold - Date.now()));
  }
  async function poll() {
    if (at.match) return update();
    const mark = turn,
      list = read(today(at.day));
    await load("live", "live=1", 0.9 * minute);
    if (!live || mark !== turn) return;
    const now = read("live");
    if (now && list) {
      const by = new Map(now.matches.map((m) => [key(m), m]));
      // A match that has left the live list has ended, so read the day again.
      const ended = list.matches.some((m) => on(m) && !by.has(key(m)));
      list.matches = list.matches.map((m) => by.get(key(m)) || m);
      if (!ended) seen.get(sport + ":" + today(at.day)).time = Date.now();
      if (ended) return update();
    }
    draw();
    plan();
  }
  // Posts about this match, through Atom's own Reddit route and its rules.
  async function talk() {
    const here = at,
      m = games.get(at.match),
      plain = (s) =>
        s
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "")
          .toLowerCase(),
      words = (n, k) =>
        k === home
          ? ["psg", "paris saint"]
          : plain(n)
              .split(/[^a-z0-9]+/)
              .filter(
                (w) =>
                  w.length > 3 &&
                  !/^(real|club|city|united|saint|sporting|athletic|town|deportivo)$/.test(
                    w,
                  ),
              )
              .concat(plain(n)),
      one = words(m.h, m.hk),
      two = words(m.a, m.ak),
      paris = [m.hk, m.ak].includes(home),
      hits = (t, all) => all.some((w) => t.includes(w)),
      all = get("reddit", {});
    let failed = false,
      posts = [];
    for (const r of paris ? ["soccer", "psg"] : ["soccer"]) {
      let e = all[r + "/top"];
      const rest = get("reddit.rest", {});
      if (!(e && e.until > Date.now()) && get("reddit.wait", 0) < Date.now())
        try {
          const now = Date.now(),
            no = Object.keys(rest)
              .filter((n) => rest[n] > now)
              .map((n) => "&no=" + encodeURIComponent(n));
          const res = await fetch(
            "/reddit?r=" +
              r +
              "&sort=top" +
              (e && e.feed ? "&feed=" + e.feed : "") +
              no.join(""),
            {
              headers: { "X-Atom-Key": get("key", "") },
              signal: ctrl.signal,
            },
          );
          const b = await res.json();
          if (!live) return;
          for (const n in b.holds) rest[n] = now + b.holds[n] * 1000;
          save("reddit.rest", rest);
          if (res.status === 429) save("reddit.wait", now + b.wait * 1000);
          if (res.status === 200 && b.posts) {
            // Saved in the Reddit screen's own form, so it need not ask again.
            e = all[r + "/top"] = {
              until: now + (b.posts.length ? b.wait : 900) * 1000,
              time: now,
              posts: b.posts,
              by: b.by,
              newest: b.newest,
              feed: b.feed,
            };
            save("reddit", all);
          } else failed = true;
          if (r === "soccer" && paris)
            await new Promise((done) => setTimeout(done, 1500));
        } catch (err) {
          failed = true;
        }
      if (!live) return;
      for (const p of (e && e.posts) || []) {
        const t = plain(p.title),
          a = hits(t, one),
          b = hits(t, two);
        // In a club's own community, its opponent is the clue.
        const rate =
          r === "psg"
            ? hits(t, m.hk === home ? two : one)
              ? 2
              : 0
            : a && b
              ? 3
              : a || b
                ? 1
                : 0;
        if (rate) posts.push({ rate, p });
      }
    }
    posts.sort((a, b) => b.rate - a.rate || b.p.date - a.p.date);
    here.talk = failed && !posts.length ? null : posts.map((x) => x.p);
    if (!here.talk) here.quiet = "Reddit isn't answering right now.";
    if (at === here) draw();
  }
  const go = (next) => {
    past.push({ ...at, top: scrollY });
    at = { tab: at.tab, day: at.day, ...next };
    wide = false;
    scrollTo(0, 0);
    update();
  };
  access.onsubmit = (e) => {
    e.preventDefault();
    save("key", access.elements[0].value.trim());
    access.elements[0].value = "";
    access.hidden = true;
    update();
  };
  main.onsubmit = async (e) => {
    if (e.target.id !== "find") return;
    e.preventDefault();
    const q = e.target.elements[0].value.trim(),
      name = "find:" + q;
    await load(name, "find=" + encodeURIComponent(q), day);
    if (!live || at.tab !== "clubs") return;
    at.found = (read(name) || { teams: [] }).teams;
    draw();
  };
  main.onclick = (e) => {
    const from = e.target.closest("[data-act]");
    if (!from) return;
    const [k, n] = from.dataset.act.split(":");
    if (k === "match") return go({ match: n });
    if (k === "team") return go({ team: n });
    if (k === "edit") return go({ edit: true });
    if (k === "back") {
      at = past.pop() || fresh;
      update();
      return scrollTo(0, at.top || 0);
    }
    if (k === "talk") {
      save("reddit.show", at.talk[+n]);
      resume = { ...at, past };
      location.hash = "#reddit";
      return;
    }
    if (k === "wide") {
      wide = !wide;
      return draw();
    }
    if (k === "tab") at = { tab: n, day: 0 };
    if (k === "day") at.day = +n;
    if (k === "part") at.part = n;
    if (k === "pick") pick = n;
    if (k === "stat") stat = n;
    if (k === "reveal") shown.add(at.match);
    if (k === "hide") {
      save("sports.hide", (hide = !hide));
      shown.clear();
    }
    if (k === "sport") {
      save("sports.sport", (sport = n));
      at = { tab: at.tab, day: 0 };
    }
    if (k === "choose") {
      chosen = chosen.includes(n)
        ? chosen.filter((c) => c !== n)
        : chosen.concat(n);
      save("sports.chosen", chosen);
      for (const s of seen.keys())
        if (s.startsWith("football:day")) seen.get(s).time = 0;
    }
    if (k === "follow") {
      const body = read("team:" + at.team);
      clubs = mine(at.team)
        ? clubs.filter((c) => c.k !== at.team)
        : clubs.concat({ k: at.team, n: body.name }).slice(0, 8);
      save("sports.clubs", clubs);
    }
    if (k === "refresh")
      for (const s of needs()) {
        const had = seen.get(sport + ":" + s[0]);
        if (had) had.time = Math.min(had.time, Date.now() - minute);
      }
    if (["sport", "hide", "refresh"].includes(k)) wide = false;
    update();
  };
  function hidden() {
    stopped = document.hidden;
    if (stopped) clearTimeout(timer);
    else update();
  }
  document.addEventListener("visibilitychange", hidden);
  access.hidden = true;
  say("");
  update();
  return () => {
    live = false;
    clearTimeout(timer);
    ctrl.abort();
    document.removeEventListener("visibilitychange", hidden);
  };
}
