import { open as social } from "./social.js";
import { open as news } from "./news.js";
import { open as settings } from "./settings.js";
import { open as diagnostics } from "./diagnostics.js";
export {
  $,
  main,
  apps,
  names,
  get,
  save,
  memory,
  mode,
  route,
  btn,
  page,
  link,
  esc,
  icons,
};
export function setMode(value) {
  mode = value;
}
const $ = (s) => document.querySelector(s),
  main = $("main"),
  apps = ["TikTok", "Sports", "X", "Reddit", "News"],
  names = apps.map((a) => a.toLowerCase());
const icons = [
  '<path id="music" d="M55 9h14q2 18 20 20v15q-12 0-20-6v29a25 25 0 1 1-29-25v16a10 10 0 1 0 15 9Z"/>',
  '<circle cx="50" cy="50" r="43" stroke="currentColor" fill="none" stroke-width="7"/><path d="M50 31l18 13-7 21H39l-7-21Z"/><path stroke="currentColor" stroke-width="6" d="M50 33V9M66 45l24-8M60 63l14 21M40 63L26 84M34 45l-24-8"/>',
  '<path fill-rule="evenodd" d="M5 7h27l23 31L82 7h9L59 44l36 49H68L43 59 14 93H5l34-40Zm13 7 54 72h10L28 14Z"/>',
  '<path d="M48 35l7-21 20 5" stroke="white" stroke-width="4" fill="none"/><circle cx="76" cy="19" r="7"/><circle cx="15" cy="48" r="10"/><circle cx="85" cy="48" r="10"/><ellipse cx="50" cy="58" rx="38" ry="26"/><g fill="#242424"><circle cx="35" cy="55" r="6"/><circle cx="65" cy="55" r="6"/><path d="M36 68q14 9 28 0" stroke="#242424" stroke-width="4" stroke-linecap="round" fill="none"/></g>',
  '<path fill-rule="evenodd" d="M5 12h76v65q0 7 7 10H16Q5 87 5 76Zm11 13v9h53v-9Zm0 20v27h23V45Zm31 0v6h22v-6Zm0 11v6h22v-6Zm0 11v6h22v-6ZM88 31h8v44q0 8-4 9-4-1-4-9Z"/>',
];
let memory = {};
function get(k, d) {
  try {
    if (memory[k] !== undefined) return memory[k];
    const stored = JSON.parse(localStorage.getItem("atom." + k));
    if (stored === null) return d;
    return (memory[k] = stored);
  } catch (e) {
    return memory[k] || d;
  }
}
function save(k, v) {
  memory[k] = v;
  try {
    localStorage.setItem("atom." + k, JSON.stringify(v));
  } catch (e) {
    $("footer span").textContent = "Storage full or unavailable";
  }
}
const esc = (v) =>
  String(v).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const btn = (text, action, active = false) =>
  '<button class="' +
  (active ? "active" : "") +
  '" data-act="' +
  esc(action) +
  '">' +
  esc(text) +
  "</button>";
const link = (text, url, primary = false) =>
  '<a rel="noreferrer" class="btn ' +
  (primary ? "primary" : "") +
  '" href="' +
  esc(url) +
  '">' +
  esc(text) +
  "</a>";
const page = (t) =>
  '<div class="row">' +
  link("‹ Home", "#home") +
  '<h1 style="margin:0">' +
  t +
  "</h1></div>";
let mode = get("mode", "Balanced"),
  cleanup = () => {},
  route;
function clock() {
  const d = new Date();
  $("header time").textContent = d.toLocaleTimeString("en-AU", {
    hour: "numeric",
    minute: "2-digit",
  });
  if ($("#face")) {
    const h = d.getHours();
    $("#face time").innerHTML =
      (h % 12 || 12) +
      ":" +
      ("0" + d.getMinutes()).slice(-2) +
      "<small> " +
      (h < 12 ? "am" : "pm") +
      "</small>";
    $("#date").textContent = d.toLocaleDateString("en-AU", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }
}
function tick() {
  if (!document.hidden) clock();
  setTimeout(tick, 60000 - (Date.now() % 60000));
}
tick();
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) clock();
});
function render() {
  cleanup();
  cleanup = () => {};
  main.onclick = main.oninput = main.onsubmit = null;

  route = location.hash.slice(1) || get("start", "home");
  if (!names.concat(["settings", "diagnostics", "home"]).includes(route))
    route = "home";
  document.body.className = route;
  document.body.dataset.mode = mode;
  scrollTo(0, 0);
  if (route === "home") {
    main.innerHTML =
      '<div id="face"><time></time><div id="date"></div></div><nav class="apps" aria-label="Apps">' +
      apps
        .map(
          (a, i) =>
            '<a href="#' +
            names[i] +
            '"><svg viewBox="0 0 100 100" aria-hidden="true">' +
            icons[i] +
            "</svg>" +
            a +
            "</a>",
        )
        .join("") +
      "</nav>";
    clock();
    return;
  }
  const feature = { news, settings, diagnostics }[route] || social;
  try {
    cleanup = feature() || (() => {});
  } catch (e) {
    main.innerHTML = page("Unable to open") + "Try reloading Atom.";
    console.error(e);
  }
}
onhashchange = render;
addEventListener("pagehide", () => {
  cleanup();
});
addEventListener("pageshow", (e) => {
  if (e.persisted) render();
});
render();
