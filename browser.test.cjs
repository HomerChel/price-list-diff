const { chromium } = require("playwright");
const { pathToFileURL } = require("node:url");
const path = require("node:path");
const fs = require("node:fs/promises");
const assert = require("node:assert/strict");
const test = require("node:test");

test("offline import, pagination, search, CSV/JSON downloads and mobile layout", async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1080, height: 1000 },
      offline: true,
    });
    page.setDefaultTimeout(6000);
    const errors = [],
      network = [];
    page.on("pageerror", (err) => errors.push(err.message));
    page.on("request", (req) => {
      if (/^https?:/.test(req.url())) network.push(req.url());
    });
    await page.goto(
      pathToFileURL(path.resolve(__dirname, process.env.DEMO || "index.html"))
        .href,
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(await page.locator("#stats b").allTextContents(), [
      "9",
      "3",
      "2",
      "2",
    ]);
    if (process.env.PREVIEW)
      await page.screenshot({ path: process.env.PREVIEW, fullPage: true });
    async function download(id) {
      const event = page.waitForEvent("download");
      await page.click(id);
      return fs.readFile(await (await event).path(), "utf8");
    }
    await page.selectOption("#filter", "Review");
    assert.equal((await download("#download")).split("\r\n").length, 3);
    assert.deepEqual(
      JSON.parse(await download("#json")).map((r) => r.sku),
      ["B-200", "C-220"],
    );
    await page.fill("#search", "xxx");
    assert.ok(
      (await page.isDisabled("#download")) && (await page.isDisabled("#json")),
    );
    const put = (id, data) =>
      page.setInputFiles("#" + id, {
        name: id + ".csv",
        mimeType: "text/csv",
        buffer: Buffer.from(data),
      });
    const list = (n) =>
      "sku,price\n" +
      Array.from({ length: 120 }, (_, i) => "X-" + i + "," + n).join("\n");
    await put("old", list(1));
    assert.ok(await page.locator("main").isHidden());
    await put("next", list(2));
    await page.waitForSelector("main");
    await page.click("#more");
    assert.equal(await page.locator("tbody td").first().innerText(), "X-50");
    assert.equal(JSON.parse(await download("#json")).length, 120);
    await page.fill("#search", "x-11");
    assert.equal((await download("#download")).split("\r\n").length, 12);
    await put("next", "sku,price\n,5");
    await page.waitForSelector("#alert:not(:empty)");
    assert.ok(await page.locator("main").isHidden());
    await page.click("#reset");
    await page.setViewportSize({ width: 360, height: 760 });
    await page.waitForSelector("main");
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    assert.deepEqual(errors, []);
    assert.deepEqual(network, []);
  } finally {
    await browser.close();
  }
});
