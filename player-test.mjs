import { chromium } from "playwright-core";
const b = await chromium.launch({ channel: "chrome" });
try {
  let p = await b.newPage({ viewport: { width: 1100, height: 660 } });
  let c = await p.context().newCDPSession(p);
  await c.send("Emulation.setCPUThrottlingRate", { rate: 16 });
  await c.send("Network.enable");
  await c.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 600,
    downloadThroughput: 48000,
    uploadThroughput: 12000,
  });
  await p.goto(
    (process.env.ORIGIN || "http://127.0.0.1:4173") +
      "/#tiktok",
  );
  await p.fill("#add input", "6718335390845095173");
  await p.click("#add button");
  await p.click("[data-act=play0]");
  let v = p.frameLocator("#player iframe").locator("video").first();
  let body = p.frameLocator("#player iframe").locator("body");
  await body.waitFor();
  await p.waitForTimeout(7000);
  console.log((await body.innerText()).slice(0, 120));
  let box = await p.locator("#player iframe").boundingBox();
  await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await v.waitFor({ timeout: 15000, state: "attached" });
  for (let i = 0; i < 3; i++) {
    await p.waitForTimeout(4500);
    console.log(
      await v.evaluate((el) => [
        el.currentTime,
        el.paused,
        el.videoWidth,
        el.videoHeight,
        el.getVideoPlaybackQuality().totalVideoFrames,
        el.getVideoPlaybackQuality().droppedVideoFrames,
      ]),
    );
  }
  await p.click("[data-act=close]");
  await p.click("#brand");
  await p.waitForSelector(".apps");
  console.log("frames remaining", p.frames().length);
} finally {
  await b.close();
}
