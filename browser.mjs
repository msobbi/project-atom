import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import fs from "node:fs";
const origin =
  process.env.ORIGIN || "http://127.0.0.1:4173";
const b = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await b.newPage({
    viewport: { width: 1200, height: 720 },
    hasTouch: true,
  });
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 120));
  });
  const click = (a) => p.click('[data-act="' + a + '"]');
  await p.goto(origin);
  await p.waitForSelector(".apps");
  assert.equal(await p.locator(".apps a").count(), 5);
  const perf = () =>
    p.evaluate(() => {
      let nav = performance.getEntriesByType("navigation")[0];
      return [
        nav.domContentLoadedEventEnd,
        nav.loadEventEnd,
        performance.getEntries().reduce((a, r) => a + (r.transferSize || 0), 0),
        performance.memory.usedJSHeapSize,
      ];
    });
  console.log("cold", await perf());
  if (process.env.SCREENSHOT)
    await p.screenshot({ path: process.env.SCREENSHOT });
  await p.goto(origin + "/#home");
  await p.reload();
  console.log("reload", await perf());
  await p.click(".gear");
  await click("mode:Data Saver");
  await p.reload();
  await p.waitForSelector('body[data-mode="Data Saver"]');
  await click("mode:Balanced");
  await p.click("#brand");
  for (let i = 0; i < 6; i++)
    for (let n of ["tiktok", "sports", "x", "reddit", "news"]) {
      await p.click('.apps a[href="#' + n + '"]');
      await p.waitForSelector(
        { news: "#filters", reddit: "#tabs", sports: "#tabs" }[n] || "#add",
      );
      await p.click("#brand");
    }
  console.log("30 visits", await perf());
  await p.click('[href="#news"]');
  if (process.env.KEY_FILE) {
    await p.fill(
      "#access input",
      fs.readFileSync(process.env.KEY_FILE, "utf8").trim().split("\n").at(-1),
    );
    await p.click("#access button");
    await p.waitForFunction(
      () =>
        document.querySelector("#info").textContent &&
        !document.querySelector("#info").textContent.includes("Updating"),
      null,
      { timeout: 60000 },
    );
    console.log(
      await p.innerText("#info"),
      await p.evaluate(() =>
        Object.keys(JSON.parse(localStorage.getItem("atom.cache"))),
      ),
    );
    if (await p.locator("#stories .line").count()) {
      await click("open:0");
      await click("save");
      await click("back");
      await click("wide");
      await click("filter:Saved");
      assert.equal(await p.locator("#stories .line.read").count(), 1);
    }
  }
  await p.click("footer a");
  await click("run");
  await p.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("finished"),
  );
  await click("play");
  await p.waitForFunction(() => !document.querySelector("video"));
  console.log(await p.inputValue("#report"));
  await p.click("#brand");
  assert.equal(await p.locator("video,iframe").count(), 0);
} finally {
  await b.close();
}
