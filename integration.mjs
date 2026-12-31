import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
let b = await chromium.launch({ channel: "chrome" });
const origin =
  process.env.ORIGIN || "http://127.0.0.1:4173";
try {
  let p = await b.newPage({
    viewport: { width: 1100, height: 660 },
    hasTouch: true,
  });
  let errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message.slice(0, 120));
    if (e.stack?.includes(origin)) errors.push(e.message);
  });
  p.on("console", (e) => {
    if (e.type() === "error") console.log(e.text().slice(0, 100));
  });
  let c = await p.context().newCDPSession(p);
  await c.send("Emulation.setCPUThrottlingRate", { rate: 16 });
  p.setDefaultTimeout(10000);
  await p.goto(origin);
  // Start from empty libraries. New visitors get suggestions that open at once.
  await p.evaluate(() => {
    for (const app of ["tiktok", "instagram", "x", "reddit"])
      localStorage.setItem("atom.list." + app, "[]");
  });
  await p.reload();
  const go = async (app) => {
    await p.tap("#brand");
    await p.tap('.apps a[href="#' + app + '"]');
  };
  const act = (a) => p.tap('[data-act="' + a + '"]');
  const add = async (raw) => {
    await p.fill("#add input", raw);
    await p.tap("#add button");
  };
  await go("tiktok");
  await add("https://fake.invalid/12345");
  assert.equal(await p.locator(".entry").count(), 0);
  await add(
    "https://www.tiktok.com/@scout2015/video/6718335390845095173?test=ignored",
  );
  await p.reload();
  await act("close").catch(() => {});
  await act("play0");
  await p.waitForTimeout(5000);
  console.log("player", await p.innerText("#loading"));
  let box = await p.locator("#player iframe").boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(3200);
  console.log(
    "TT playback",
    await p
      .frameLocator("#player iframe")
      .locator("video")
      .first()
      .evaluate(
        (v) => [
          v.currentTime,
          v.paused,
          v.getVideoPlaybackQuality().droppedVideoFrames,
          v.getVideoPlaybackQuality().totalVideoFrames,
        ],
        { timeout: 10000 },
      )
      .catch(() => null),
  );
  console.log("play", await p.innerText("#loading"));
  if ((await p.innerText("#loading")) === "Playing") {
    if (await p.locator("#mute").isVisible()) await act("mute");
    await p.waitForTimeout(400);
    console.log("mute", await p.innerText("#mute"));
    await act("toggle");
    await p.waitForTimeout(500);
    console.log("pause", await p.innerText("#loading"));
  }
  await p.context().setOffline(true);
  await p.waitForSelector('#loading:text("Connection lost")');
  await p.context().setOffline(false);
  await act("retry");
  assert.equal(await p.locator("#player iframe").count(), 1);
  await act("close");
  assert.equal(await p.locator("iframe").count(), 0);
  console.log("recovery + cleanup OK");
  await go("instagram");
  await add("@instagram");
  await add("https://www.instagram.com/reel/C12345678/?igsh=drop");
  assert.equal(await p.locator(".entry").count(), 2);
  await act("remove0");
  await add("https://www.instagram.com/p/fA9uwTtkSN/");
  await act("close").catch(() => {});
  await act("play0");
  await p.waitForTimeout(4500);
  console.log(
    "IG frames",
    p.frames().map((f) => f.url().split("?")[0].slice(0, 75)),
  );
  await act("close");
  await go("x");
  await add("@TwitterDev");
  await add("https://x.com/jack/status/20");
  await act("close").catch(() => {});
  await act("play0");
  await p.waitForTimeout(4500);
  console.log(
    "X frames",
    p.frames().map((f) => f.url().split("?")[0].slice(0, 75)),
  );
  await act("close");
  await go("reddit");
  await act("wide");
  await act("library");
  await add("r/technology");
  await act("scope0");
  assert.equal(
    await p.getAttribute("#search input", "placeholder"),
    "Search r/technology/",
  );
  await add("https://www.reddit.com/r/technology/comments/abcd/test_thread/");
  assert.equal(await p.locator(".entry").count(), 2);
  console.log("libraries OK");
  await go("news");
  if (process.env.KEY_FILE) {
    await p.fill(
      "#access input",
      fs.readFileSync(process.env.KEY_FILE, "utf8").trim().split("\n").at(-1),
    );
    await p.tap("#access button");
    await p.waitForFunction(
      () => document.querySelector("#info").textContent.includes("cached"),
      null,
      { timeout: 70000 },
    );
    console.log(await p.innerText("#info"));
    if (await p.locator("[data-act=more]").count()) {
      await act("more");
      assert.ok((await p.locator("#stories .line").count()) <= 20);
      await act("prev");
    }
    await act("open:0");
    await act("save");
    await act("back");
    await act("wide");
    await act("filter:Saved");
    assert.equal(await p.locator("#stories .line").count(), 1);
    await act("wide");
    await p.context().setOffline(true);
    await act("refresh");
    await p.waitForTimeout(1200);
    console.log("offline", await p.innerText("#info"));
    for (let app of ["instagram", "x", "reddit", "tiktok", "news"])
      await go(app);
    await act("wide");
    await act("filter:Saved");
    assert.equal(await p.locator("#stories .line.read").count(), 1);
    console.log("offline OK");
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
