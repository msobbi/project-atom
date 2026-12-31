import { chromium } from "playwright-core";
import assert from "node:assert/strict";
let b = await chromium.launch({ channel: "chrome" });
try {
  let p = await b.newPage({ hasTouch: true });
  await p.goto("http://127.0.0.1:4173/");
  for (let [width, height] of [
    [1200, 720],
    [960, 540],
    [800, 480],
    [390, 844],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForSelector(".apps");
    console.log(
      width,
      await p.evaluate(() => [
        document.body.scrollWidth,
        document.body.scrollHeight,
      ]),
    );
    if (width === 1200) await p.screenshot({ path: "../Launcher.png" });
    assert.equal(await p.evaluate(() => document.body.scrollWidth), width);
    assert.equal(await p.evaluate(() => document.body.scrollHeight), height);
    await p.tap('.apps a[href="#news"]');
    await p.waitForSelector("#filters");
    await p.tap("#brand");
    await p.waitForSelector(".apps");
  }
  await p.tap('[href="#tiktok"]');
  assert.equal(
    await p.locator(".primary").getAttribute("href"),
    "https://www.tiktok.com/foryou",
  );
} finally {
  await b.close();
}
