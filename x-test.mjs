// Live check. Contacts X. Frame loading and visible post text are separate results.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = process.env.ORIGIN || "http://127.0.0.1:4173";
const b = await chromium.launch({ channel: "chrome" });
try {
  // The second post no longer exists on X. It was the RC2 sample.
  await Promise.all(
    [
      ["https://x.com/jack/status/20", /just setting up my twttr/],
      ["https://x.com/TwitterDev/status/560070183650213889", /not found/i],
    ].map(async ([url, expected]) => {
      const p = await (
        await b.newContext({ viewport: { width: 1150, height: 640 } })
      ).newPage();
      p.setDefaultTimeout(20000);
      await p.goto(origin + "/#x");
      await p.evaluate(() => localStorage.setItem("atom.key", '"canary"'));
      await p.fill("#add input", url);
      await p.click("#add button");
      await p.click("[data-act=play0]");
      await p.waitForFunction(
        () => document.querySelector("#loading").textContent !== "Loading…",
      );
      console.log("frame loaded", url, await p.innerText("#loading"));
      const body = p.frameLocator("#player iframe").locator("body");
      await body.getByText(expected).first().waitFor();
      console.log(
        "visible",
        JSON.stringify((await body.innerText()).slice(0, 90)),
      );
      const frame = p.frames().find((f) => f.parentFrame());
      const access = await frame.evaluate(() => {
        try {
          return "read " + parent.localStorage.getItem("atom.key");
        } catch (e) {
          return e.name;
        }
      });
      assert.equal(access, "SecurityError");
      console.log("Atom storage from X frame:", access);
      if (process.env.SHOT)
        await p.screenshot({
          path: process.env.SHOT + url.split("/").at(-1) + ".png",
        });
      assert.equal(await p.locator("#player a").getAttribute("href"), url);
      await p.click("[data-act=close]");
      assert.equal(await p.locator("iframe").count(), 0);
      // Chrome reports the end of another site's process slightly later.
      for (let i = 0; i < 30 && p.frames().length > 1; i++)
        await p.waitForTimeout(100);
      assert.equal(p.frames().length, 1);
    }),
  );
} finally {
  await b.close();
}
