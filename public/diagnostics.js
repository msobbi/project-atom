import { $, main, get, memory, mode, btn, page } from "./atom.js";
export function open() {
  let live = true,
    raf,
    video,
    timeout,
    controller = new AbortController(),
    running = false;
  const now = () => performance.now(),
    round = (n) => Math.round(n * 10) / 10;
  main.innerHTML =
    page("Atom Diagnostics") +
    '<p>While parked, run checks, tap the response pad several times and test a clip. Results stay here. Reload to check storage persistence.</p><div class="row">' +
    btn("Run checks", "run", true) +
    btn("Tap response pad", "tap") +
    btn("Copy report", "copy") +
    '</div><section><div class="row"><select id="size" aria-label="Resolution">' +
    [360, 480, 720, 1080]
      .map(
        (n) =>
          "<option " +
          (n === get("quality", mode === "Data Saver" ? 360 : 480)
            ? "selected"
            : "") +
          ' value="' +
          n +
          '">' +
          n +
          "p</option>",
      )
      .join("") +
    '</select><select id="fps" aria-label="Frame rate"><option>30</option><option>24</option><option>60</option></select> fps ' +
    btn("Play test", "play") +
    btn("Stop", "stop") +
    '</div><div id="screen"></div><small>Six-second synthetic H.264 clips • Silent • Low complexity</small></section><p id="status" role="status"></p><textarea id="report" aria-label="Diagnostic report" readonly></textarea>';
  const report = $("#report"),
    status = $("#status"),
    v = document.createElement("video"),
    nav = performance.getEntriesByType("navigation")[0],
    result = {};
  function log(k, x) {
    if (!live) return;
    result[k] = x;
    report.value = Object.keys(result)
      .map((key) => key + ": " + result[key])
      .join("\n");
  }
  log("Atom 1.0 RC2", new Date().toISOString() + " / " + mode);
  log(
    "Browser",
    (navigator.userAgent.match(/(?:Chrome|Chromium)\/[\d.]+/) || [
      "Unknown",
    ])[0] +
      " / " +
      innerWidth +
      "×" +
      innerHeight,
  );
  if (nav)
    log(
      "Document",
      nav.type +
        ", " +
        round(nav.responseStart) +
        " ms TTFB, " +
        round(nav.domContentLoadedEventEnd) +
        " ms DOM ready, " +
        nav.transferSize +
        " B transferred",
    );
  log(
    "Resources at entry",
    performance
      .getEntriesByType("resource")
      .reduce((s, r) => s + (r.transferSize || 0), 0) + " B transferred",
  );
  log(
    "APIs",
    Object.entries({
      MSE: window.MediaSource,
      MediaCapabilities: navigator.mediaCapabilities,
      WebGL: document.createElement("canvas").getContext("webgl"),
      Fullscreen: document.fullscreenEnabled,
      SW: navigator.serviceWorker,
      Pointer: window.PointerEvent,
      Cookies: navigator.cookieEnabled,
      FrameStats: v.getVideoPlaybackQuality,
      Touch: navigator.maxTouchPoints,
    })
      .map(([a, b]) => a + " " + (b ? "yes" : "no"))
      .join(", "),
  );
  for (let type of [
    'video/mp4; codecs="avc1.64001f"',
    'video/webm; codecs="vp09.00.31.08"',
    'video/mp4; codecs="av01.0.05M.08"',
  ]) {
    log(
      type,
      (v.canPlayType(type) || "no") +
        " / MSE " +
        !!(window.MediaSource && MediaSource.isTypeSupported(type)),
    );
    if (navigator.mediaCapabilities && navigator.mediaCapabilities.decodingInfo)
      navigator.mediaCapabilities
        .decodingInfo({
          type: "file",
          video: {
            contentType: type,
            width: 1280,
            height: 720,
            bitrate: 2000000,
            framerate: 30,
          },
        })
        .then((r) =>
          log(
            type.split('"')[1] + " 720p30 prediction",
            "supported " +
              r.supported +
              ", smooth " +
              r.smooth +
              ", power efficient " +
              r.powerEfficient,
          ),
        )
        .catch(() => log(type + " prediction", "unknown"));
  }
  for (let key of ["localStorage", "sessionStorage"])
    try {
      let db = window[key],
        last = db.getItem("atom.check");
      db.setItem("atom.check", new Date().toISOString());
      log(key, last ? "last visit " + last : "first write OK");
    } catch (e) {
      log(key, "blocked");
    }
  if (navigator.storage && navigator.storage.estimate)
    navigator.storage
      .estimate()
      .then((r) =>
        log("Origin quota estimate", Math.round(r.quota / 1048576) + " MiB"),
      )
      .catch(() => {});
  const taps = [];
  $("[data-act=tap]").onpointerdown = (e) => {
    let t = e.timeStamp > 1e12 ? now() : e.timeStamp;
    requestAnimationFrame(() => {
      taps.push(round(now() - t));
      log("Input to next RAF (ms)", taps.slice(-8).join(", "));
    });
  };
  async function run() {
    if (running || video) {
      status.textContent = "Wait for the current test to finish.";
      return;
    }
    running = true;
    status.textContent = "Testing rendering and network…";
    let t = now(),
      x = 1;
    for (let i = 0; i < 2000000; i++) x = Math.imul(x ^ i, 16777619);
    log("2M integer iterations", round(now() - t) + " ms / " + x);
    if (performance.memory)
      log(
        "JS heap estimate",
        round(performance.memory.usedJSHeapSize / 1048576) + " MiB",
      );
    let times = [];
    await new Promise((done) => {
      function frame(t) {
        times.push(t);
        if (times.length < 61) raf = requestAnimationFrame(frame);
        else done();
      }
      raf = requestAnimationFrame(frame);
    });
    log(
      "60 RAF intervals",
      round(60000 / (times[60] - times[0])) +
        " fps, worst " +
        round(Math.max(...times.slice(1).map((t, i) => t - times[i]))) +
        " ms",
    );
    // A dead connection must not leave the page waiting indefinitely.
    let limit = setTimeout(() => controller.abort(), 60000);
    try {
      let rtts = [];
      for (let n of [0, 0, 0, 524288]) {
        t = now();
        let r = await fetch("/probe?n=" + n, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!r.ok) throw Error();
        let b = await r.arrayBuffer();
        if (b.byteLength !== n) throw Error();
        let dt = now() - t;
        if (!n) rtts.push(round(dt));
        else log("512 KiB effective", round((n * 8) / dt / 1000) + " Mbps");
      }
      log("Edge round trips (ms)", rtts.join(", "));
    } catch (e) {
      log("Network", "failed or interrupted");
    }
    clearTimeout(limit);
    if (live && controller.signal.aborted) controller = new AbortController();
    running = false;
    if (live)
      status.textContent =
        "Checks finished. Select a clip to measure playback.";
  }
  function stop() {
    clearTimeout(timeout);
    if (!video) return;
    video.onended = video.onerror = video.onwaiting = null;
    video.pause();
    video.removeAttribute("src");
    video.load();
    video.remove();
    video = null;
  }
  function play() {
    if (running) {
      status.textContent = "Wait for network checks to finish.";
      return;
    }
    stop();
    let size = $("#size").value,
      fps = $("#fps").value,
      key = size + "p" + fps,
      start = now(),
      waits = 0,
      first;
    let el = (video = document.createElement("video"));
    el.playsInline = true;
    el.muted = true;
    el.controls = true;
    $("#screen").append(el);
    el.src = "/" + size + "-" + fps + ".mp4";
    status.textContent = "Testing " + key + "…";
    el.onplaying = () => {
      if (!first) first = now();
    };
    el.onwaiting = () => {
      if (first) waits++;
    };
    function finish(msg) {
      if (video !== el) return;
      let q = el.getVideoPlaybackQuality ? el.getVideoPlaybackQuality() : null;
      log(
        key,
        msg +
          " / " +
          (q
            ? q.droppedVideoFrames + " dropped of " + q.totalVideoFrames
            : "frame counts unavailable") +
          ", " +
          waits +
          " waits, " +
          round(now() - start) +
          " ms elapsed, startup " +
          (first ? round(first - start) + " ms" : "unknown"),
      );
      status.textContent = result[key];
      stop();
    }
    el.onended = () => finish("complete");
    el.onerror = () => finish("media error");
    timeout = setTimeout(() => finish("timeout"), 25000);
    el.play().catch(() => finish("playback blocked"));
  }
  main.onclick = async (e) => {
    switch (e.target.dataset.act) {
      case "run":
        run();
        break;
      case "stop":
        stop();
        status.textContent = "Stopped";
        break;
      case "play":
        play();
        break;
      case "copy":
        try {
          await navigator.clipboard.writeText(report.value);
          status.textContent = "Copied";
        } catch (e) {
          report.select();
          status.textContent = "Report selected. Use Copy.";
        }
    }
  };
  function hidden() {
    if (document.hidden && video) {
      stop();
      status.textContent = "Playback stopped while hidden.";
    }
  }
  document.addEventListener("visibilitychange", hidden);
  return () => {
    live = false;
    stop();
    cancelAnimationFrame(raf);
    controller.abort();
    document.removeEventListener("visibilitychange", hidden);
  };
}
