/**
 * Generic headless page fetcher (no auth).
 * Usage: node scripts/browse.js <url>
 *
 * Outputs to: .tmp/browse.png
 * Prints page text to stdout.
 */

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TMP = path.join(ROOT, ".tmp");

const url = process.argv[2];
if (!url) {
  console.error("Usage: node scripts/browse.js <url>");
  process.exit(1);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  });

  await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
  await page.waitForTimeout(2000);

  fs.mkdirSync(TMP, { recursive: true });
  const screenshotPath = path.join(TMP, "browse.png");
  await page.screenshot({ path: screenshotPath });
  console.log(`SCREENSHOT:${screenshotPath}`);

  const text = await page.evaluate(() => document.body.innerText);
  console.log("CONTENT:\n", text.slice(0, 5000));

  await browser.close();
})();
