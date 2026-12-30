import {
  $,
  main,
  apps,
  get,
  save,
  memory,
  mode,
  btn,
  page,
  link,
  setMode,
} from "./atom.js";
import { preferences, change } from "./sources.js";
export function open() {
  function draw() {
    main.innerHTML =
      page("Settings") +
      '<section><h2>Performance</h2><div class="row">' +
      ["Balanced", "Performance", "Data Saver"]
        .map((v) => btn(v, "mode:" + v, mode === v))
        .join("") +
      "</div><p>" +
      {
        Balanced: "Subtle transitions and 20 headlines per page.",
        Performance: "No transitions and 10 headlines per page.",
        "Data Saver":
          "Manual news refresh, 8 headlines per page and smaller feed requests.",
      }[mode] +
      '</p><div class="row">Start in <select id="start">' +
      ["Home", ...apps]
        .map(
          (v) =>
            "<option " +
            (get("start", "home") === v.toLowerCase() ? "selected" : "") +
            ">" +
            v +
            "</option>",
        )
        .join("") +
      '</select> Diagnostic video <select id="quality">' +
      [360, 480, 720, 1080]
        .map(
          (n) =>
            "<option " +
            (get("quality", mode === "Data Saver" ? 360 : 480) === n
              ? "selected"
              : "") +
            ' value="' +
            n +
            '">' +
            n +
            "p</option>",
        )
        .join("") +
      "</select></div><small>Social sites and embedded players manage their own quality.</small></section>" +
      preferences() +
      '<section><h2>Accounts & privacy</h2><p>No accounts connected to Atom. Sign in, disconnect or log out directly on each service. Clearing Atom leaves those sessions intact.</p><p>Preferences, saved links, reading history and news access stay in this browser. Other vehicle users may see them. Cloudflare handles web requests. Loading a post contacts its platform. Diagnostics are local. Atom cannot detect Park.</p><div class="row">' +
      btn("Clear news cache", "cache") +
      btn("Reset preferences", "prefs") +
      btn("Delete Atom data", "delete") +
      link("Diagnostics", "#diagnostics") +
      '</div><small id="notice">Project Atom • 1.0 RC2</small></section>';
    $("#start").onchange = (e) => save("start", e.target.value.toLowerCase());
    $("#quality").onchange = (e) => save("quality", +e.target.value);
  }
  draw();
  main.onclick = (e) => {
    let a = e.target.dataset.act;
    if (!a) return;
    if (a.startsWith("mode:")) {
      setMode(a.slice(5));
      save("mode", mode);
      document.body.dataset.mode = mode;
      draw();
      return;
    }
    if (change(a)) {
      draw();
      return;
    }
    if (
      a === "delete" &&
      !confirm("Delete all Atom data including locally saved items?")
    )
      return;
    if (a === "prefs" && !confirm("Restore default preferences?")) return;
    let keys =
      a === "cache"
        ? ["cache"]
        : ["mode", "start", "quality", "topics", "sources"];
    try {
      if (a === "delete") {
        keys = [
          ...Object.keys(memory),
          ...Object.keys(localStorage)
            .filter((k) => k.startsWith("atom."))
            .map((k) => k.slice(5)),
        ];
        sessionStorage.removeItem("atom.check");
      }
      keys.forEach((k) => {
        delete memory[k];
        localStorage.removeItem("atom." + k);
      });
      setMode(get("mode", "Balanced"));
      document.body.dataset.mode = mode;
      draw();
      $("#notice").textContent = "Done.";
    } catch (e) {
      $("#notice").textContent =
        "Storage unavailable. Clear site data in your browser.";
    }
  };
}
