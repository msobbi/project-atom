import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--disable-gpu", "--js-flags=--max-old-space-size=64"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1100, height: 660 },
    hasTouch: true,
  });
  const c = await page.context().newCDPSession(page);
  let errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await c.send("Emulation.setCPUThrottlingRate", { rate: 16 });
  await c.send("Network.enable");
  await c.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 600,
    downloadThroughput: 384000 / 8,
    uploadThroughput: 96000 / 8,
  });
  page.setDefaultTimeout(60000);
  // Apps open on provider players. Repeated visits must not load them.
  await c.send("Network.setBlockedURLs", {
    urls: ["*tiktok.com*", "*instagram.com*", "*twitter.com*"],
  });
  await page.goto(
    process.env.ORIGIN || "http://127.0.0.1:4173",
  );
  await page.waitForSelector(".apps");
  console.log(
    "cold",
    await page.evaluate(() => [
      performance.getEntriesByType("navigation")[0].loadEventEnd,
      performance.getEntriesByType("paint").map((p) => [p.name, p.startTime]),
    ]),
  );
  for (let h of [480, 720]) {
    await page.tap("footer a");
    await page.selectOption("#size", String(h));
    await page.tap("[data-act=play]");
    await page.waitForFunction(() => !document.querySelector("video"));
    console.log(h, await page.innerText("#status"));
    await page.tap("#brand");
    await page.waitForSelector(".apps");
  }
  let times = [];
  for (let i = 0; i < 250; i++) {
    let name = ["tiktok", "instagram", "x", "reddit", "news"][i % 5];
    let elapsed = await page.evaluate(async (n) => {
      let t = performance.now();
      document.querySelector('.apps a[href="#' + n + '"]').click();
      while (
        !document.querySelector(
          { news: "#stories", reddit: "#posts" }[n] || "#add",
        )
      )
        await new Promise(requestAnimationFrame);
      let elapsed = performance.now() - t;
      document.querySelector("#brand").click();
      while (!document.querySelector(".apps"))
        await new Promise(requestAnimationFrame);
      return elapsed;
    }, name);
    times.push(elapsed);
    if ([4, 49, 99, 249].includes(i)) {
      await c.send("HeapProfiler.collectGarbage");
      console.log(
        "visits",
        i + 1,
        (await c.send("Runtime.getHeapUsage")).usedSize,
        await c.send("Memory.getDOMCounters"),
      );
    }
  }
  console.log(
    "first five",
    times.slice(0, 5),
    "warm median/p95",
    times
      .slice(5)
      .sort((a, b) => a - b)
      .filter((_, i) => i === 122 || i === 232),
  );
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
