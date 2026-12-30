import { chromium } from "playwright-core";
const origin = "http://127.0.0.1:4173";
const b = await chromium.launch({ channel: "chrome" });
try {
  for (let url of [origin + "/#tiktok", "https://www.tiktok.com/foryou"]) {
    let p = await b.newPage({ viewport: { width: 1200, height: 720 } });
    let c = await p.context().newCDPSession(p);
    await c.send("Network.enable");
    await c.send("Performance.enable");
    let bytes = 0,
      count = 0,
      allBytes = 0;
    p.on("requestfinished", async (r) => {
      try {
        allBytes += (await r.sizes()).responseBodySize;
      } catch {}
    });
    c.on("Network.loadingFinished", (e) => {
      bytes += e.encodedDataLength;
      count++;
    });
    try {
      let r = await p.goto(url, {
        waitUntil: "domcontentloaded",
        timeout: 25000,
      });
      console.log(url, r.status(), await p.title());
      if (url.startsWith(origin)) {
        await p.fill("#add input", "6718335390845095173");
        await p.click("#add button");
        await p.click("[data-act=play0]");
      }
      await p.waitForTimeout(6000);
      let ms = (await c.send("Performance.getMetrics")).metrics.filter((m) =>
        ["ScriptDuration", "TaskDuration", "JSHeapUsedSize", "Nodes"].includes(
          m.name,
        ),
      );
      console.log(
        allBytes,
        bytes,
        count,
        ms,
        await p.evaluate(
          () =>
            performance.getEntriesByType("navigation")[0]
              .domContentLoadedEventEnd,
        ),
      );
      console.log(
        await p
          .locator("body")
          .innerText()
          .then((s) => s.slice(0, 100)),
      );
      if (url.startsWith(origin)) {
        console.log(
          await p
            .frames()[1]
            .locator("body")
            .innerText({ timeout: 3000 })
            .then((s) => s.slice(0, 100)),
        );
        await p.click("#brand");
        await p.waitForSelector(".apps");
        await p.waitForTimeout(300);
        console.log("remaining frames", p.frames().length);
      }
    } catch (e) {
      console.log(e.message.slice(0, 150));
    }
    await p.close();
  }
} finally {
  await b.close();
}
