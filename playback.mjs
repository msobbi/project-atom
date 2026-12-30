import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:4173/diagnostics");
  await p.waitForSelector("#size");
  for (let h of [360, 480, 720, 1080])
    for (let fps of [24, 30, 60]) {
      await p.selectOption("#size", String(h));
      await p.selectOption("#fps", String(fps));
      await p.click("[data-act=play]");
      await p.waitForFunction(() => !document.querySelector("video"));
      let result = await p.innerText("#status");
      console.log(h, fps, result);
      assert.match(result, /complete/);
    }
} finally {
  await b.close();
}
