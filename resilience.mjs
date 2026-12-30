// Deterministic fault tests. Everything external is stubbed, so no provider is contacted.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright-core";
const origin = "https://atom.invalid",
  X = "https://platform.twitter.com",
  KEY = "local-test-only-key";
let browser, worker;
before(async () => {
  const code = execFileSync(process.execPath, ["pack.mjs"]);
  worker = (
    await import("data:text/javascript;base64," + code.toString("base64"))
  ).default;
  browser = await chromium.launch({ channel: "chrome" });
});
after(() => browser?.close());
const stories = (i, n = 16) =>
  Array.from({ length: n }, (_, k) => ({
    title: "Feed " + i + " story " + k,
    url: "https://www.theguardian.com/" + i + "/" + k,
    date: Date.parse("2026-12-30") - k * 60000 - i,
    summary: "Summary",
    source: i < 10 ? "The Guardian" : "BBC News",
  }));
// feeds(ids, call) returns {id: items|null}, or a promise that never settles.
async function atom(
  t,
  { store = {}, feeds, social = "<p>stub</p>", at = "13:42:00" } = {},
) {
  const context = await browser.newContext({
    viewport: { width: 1100, height: 660 },
    hasTouch: true,
    locale: "en-AU",
    timezoneId: "Australia/Sydney",
  });
  t.after(() => context.close());
  const page = await context.newPage(),
    log = { feeds: [], social: [], errors: [] };
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => log.errors.push(e.message));
  await page.clock.install({ time: new Date("2026-12-30T" + at + "+11:00") });
  await page.addInitScript((data) => {
    if (top !== window || sessionStorage.seeded) return;
    sessionStorage.seeded = 1;
    for (const k in data) localStorage.setItem("atom." + k, data[k]);
  }, store);
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) {
      log.social.push(url.href);
      return route.fulfill({ contentType: "text/html", body: social });
    }
    if (url.pathname.startsWith("/feed")) {
      const ids = url.searchParams.get("i").split(",").map(Number);
      log.feeds.push(ids);
      const body = await feeds(ids, log.feeds.length);
      return route
        .fulfill({ json: url.pathname === "/feed" ? body[ids[0]] : body })
        .catch(() => {});
    }
    const r = await worker.fetch(new Request(url), {});
    return route.fulfill({
      status: r.status,
      headers: Object.fromEntries(r.headers),
      body: Buffer.from(await r.arrayBuffer()),
    });
  });
  const go = async (hash) => {
    await page.evaluate((h) => (location.hash = h), hash);
    await page.waitForSelector("body." + hash + " main > *");
  };
  await page.goto(origin + "/");
  return {
    page,
    log,
    go,
    context,
    act: (a) => page.click('[data-act="' + a + '"]'),
    info: () => page.innerText("#info"),
  };
}
const all = (ids) => Object.fromEntries(ids.map((i) => [i, stories(i)]));
const settled = (page) =>
  page.waitForFunction(() =>
    /cached|unavailable/.test(document.querySelector("#info").textContent),
  );
const list = (app, ...urls) => ({ ["list." + app]: JSON.stringify(urls) });
const tiktoks = Array.from({ length: 9 }, (_, i) => "671833539084509517" + i);

test("News refresh needs at most four requests, two at a time", async (t) => {
  let active = 0,
    peak = 0;
  const { page, log, go } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: async (ids) => {
      peak = Math.max(peak, ++active);
      await new Promise((r) => setTimeout(r, 60));
      active--;
      return all(ids);
    },
  });
  await go("news");
  await settled(page);
  assert.deepEqual(
    log.feeds.flat().sort((a, b) => a - b),
    [...Array(13).keys()],
  );
  assert.ok(log.feeds.length <= 4, log.feeds.length + " requests");
  assert.ok(peak <= 2, "peak " + peak);
  assert.equal(await page.locator("article").count(), 20);
});
test("a stalled feed cannot lock News refresh", async (t) => {
  const { page, go, act, info } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids, call) => (call === 1 ? new Promise(() => {}) : all(ids)),
  });
  await go("news");
  await page.waitForSelector("article");
  await page.clock.fastForward(30000);
  await settled(page);
  assert.match(await info(), /feeds? unavailable/);
  await act("refresh");
  await page.waitForFunction(() =>
    /^Showing cached/.test(document.querySelector("#info").textContent),
  );
});
test("leaving News keeps feeds that already arrived", async (t) => {
  const { page, go } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: (ids, call) => (call === 1 ? all(ids) : new Promise(() => {})),
  });
  await go("news");
  await page.waitForSelector("article");
  await go("home");
  const kept = await page.evaluate(() =>
    Object.keys(JSON.parse(localStorage.getItem("atom.cache") || "{}")),
  );
  assert.ok(kept.length >= 1, "nothing kept");
});
test("News pages stay bounded and usable offline", async (t) => {
  const { page, go, act, context, info, log } = await atom(t, {
    store: { key: JSON.stringify(KEY) },
    feeds: all,
  });
  await go("news");
  await settled(page);
  await context.setOffline(true);
  const seen = new Set();
  for (;;) {
    const titles = await page.locator("article h2").allTextContents();
    assert.ok(titles.length <= 20);
    titles.forEach((x) => seen.add(x));
    if (!(await page.locator('[data-act="more"]').count())) break;
    await act("more");
  }
  assert.equal(seen.size, 13 * 16);
  const before = log.feeds.length;
  await act("refresh");
  assert.match(await info(), /^Offline/);
  assert.equal(log.feeds.length, before);
  await go("home");
  await go("news");
  assert.equal(await page.locator("article").count(), 20);
  assert.deepEqual(log.errors, []);
});
test("rapid Next taps load only the post you stop on", async (t) => {
  const { page, log, go, act } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await act("play0");
  for (let i = 0; i < 8; i++) {
    await act("next");
    await page.clock.runFor(150);
  }
  await page.clock.runFor(1000);
  await page.waitForFunction(() =>
    document.querySelector("#player iframe").src.includes("5178"),
  );
  assert.match(await page.innerText("#player small"), /9 \/ 9/i);
  assert.equal(await page.locator("iframe").count(), 1);
  assert.ok(log.social.length <= 2, log.social.length + " players loaded");
  await go("home");
  assert.equal(page.frames().length, 1);
});
test("a single Next tap starts loading immediately", async (t) => {
  const { page, go, act } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await act("play0");
  await page.clock.runFor(2000);
  const src = await page.evaluate(() => {
    document.querySelector('[data-act="next"]').click();
    return document.querySelector("#player iframe").src;
  });
  assert.match(src, /5171/);
});
test("the offline notice is not replaced by a slow-load notice", async (t) => {
  const { page, go, act, context } = await atom(t, {
    store: list("tiktok", ...tiktoks),
  });
  await go("tiktok");
  await context.setOffline(true);
  await act("play0");
  await page.clock.fastForward(25000);
  assert.match(await page.innerText("#loading"), /^Offline/);
});
test("X shows an unavailable post only on word from the active X frame", async (t) => {
  const { page, go, act } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<script>onmessage=e=>parent.postMessage(e.data,'*')</script>post",
  });
  await go("x");
  await act("play0");
  const frame = page.locator("#player iframe");
  assert.ok((await frame.getAttribute("src")).startsWith(X + "/"));
  const sandbox = (await frame.getAttribute("sandbox")) || "";
  assert.match(sandbox, /allow-scripts/);
  assert.doesNotMatch(sandbox, /allow-top-navigation|allow-forms/);
  await page.waitForFunction(() =>
    /^Use Open/.test(document.querySelector("#loading").textContent),
  );
  const missing = { "twttr.embed": { method: "twttr.private.no_results" } };
  await page.evaluate((m) => postMessage(m, "*"), missing);
  await page.clock.runFor(200);
  assert.match(await page.innerText("#loading"), /^Use Open/, "spoofed");
  await page.evaluate(
    ([m, o]) =>
      document.querySelector("#player iframe").contentWindow.postMessage(m, o),
    [missing, X],
  );
  await page.waitForFunction(
    () =>
      document.querySelector("#loading").textContent ===
      "This post is unavailable.",
  );
  assert.equal(
    await page.locator('#player a:text("Open")').getAttribute("href"),
    "https://x.com/who/status/123456",
  );
});
test("full or damaged storage does not break any screen", async (t) => {
  const { page, go, log } = await atom(t, {
    store: { "list.tiktok": '["trunc', cache: "{", saved: "nope", mode: "" },
    feeds: all,
  });
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  for (const s of [
    "tiktok",
    "instagram",
    "x",
    "reddit",
    "news",
    "settings",
    "diagnostics",
  ]) {
    await go(s);
    assert.doesNotMatch(await page.innerText("main"), /Unable to open/, s);
  }
  await go("tiktok");
  await page.fill("#add input", "@someone");
  await page.click("#add button");
  await go("home");
  await go("tiktok");
  assert.equal(await page.locator(".entry").count(), 1);
  assert.deepEqual(log.errors, []);
});
test("a stalled network probe releases Diagnostics", async (t) => {
  const { page, go, act } = await atom(t);
  await page.route("**/probe**", () => {});
  await go("diagnostics");
  await act("run");
  await page
    .waitForFunction(
      () => /RAF intervals/.test(document.querySelector("#report").value),
      null,
      { timeout: 15000 },
    )
    .catch(() => page.clock.runFor(3000));
  await page.clock.fastForward(61000);
  await page.waitForFunction(() =>
    /^Checks finished/.test(document.querySelector("#status").textContent),
  );
  assert.match(
    await page.inputValue("#report"),
    /Network: failed or interrupted/,
  );
});
test("the X panel keeps its RC2 colour behind a light-scheme post", async (t) => {
  const { page, go, act } = await atom(t, {
    store: list("x", "https://x.com/who/status/123456"),
    social: "<!doctype html><p>post</p>",
  });
  await go("x");
  await act("play0");
  await page.waitForFunction(() =>
    /^Use Open/.test(document.querySelector("#loading").textContent),
  );
  const box = await page.locator("#player iframe").boundingBox();
  const shot = await page.screenshot({
    clip: {
      x: box.x + box.width / 2,
      y: box.y + box.height / 2,
      width: 4,
      height: 4,
    },
  });
  const pixel = await page.evaluate(async (src) => {
    const img = new Image();
    img.src = "data:image/png;base64," + src;
    await img.decode();
    const c = document.createElement("canvas").getContext("2d");
    c.drawImage(img, 0, 0);
    return [...c.getImageData(1, 1, 1, 1).data].slice(0, 3);
  }, shot.toString("base64"));
  assert.deepEqual(pixel, [8, 14, 22]);
});
const face = (page) =>
  page.evaluate(() =>
    document.querySelector("#face time").textContent.replace(/\s/g, " "),
  );
for (const [at, shown] of [
  ["00:05:00", "12:05 am"],
  ["09:07:00", "9:07 am"],
  ["12:30:00", "12:30 pm"],
  ["13:42:00", "1:42 pm"],
  ["23:59:00", "11:59 pm"],
])
  test("the home clock shows " + at + " as " + shown, async (t) => {
    const { page } = await atom(t, { at });
    assert.equal(await face(page), shown);
  });
test("the clock turns over on the minute, repeatedly", async (t) => {
  const { page, go } = await atom(t, { at: "13:42:40" });
  assert.equal(await face(page), "1:42 pm");
  await page.clock.runFor(21000);
  assert.equal(await face(page), "1:43 pm");
  await page.clock.runFor(60000);
  assert.equal(await face(page), "1:44 pm");
  await go("settings");
  await page.clock.runFor(60000);
  assert.match(await page.innerText("header time"), /^1:45\spm$/);
});
test("the clock is right as soon as the screen wakes", async (t) => {
  const { page } = await atom(t, { at: "13:42:10" });
  const hide = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => h,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  await page.clock.runFor(305000);
  await hide(false);
  assert.equal(await face(page), "1:47 pm");
});
