/**
 * Fetch a tweet using a headless browser.
 * Usage: node scripts/twitter/browse.js <tweet-url>
 *
 * Optional: auth/x-cookies.json for authenticated access.
 * Without cookies, some tweets may not load (login walls).
 *
 * Outputs to: .tmp/tweet.png, .tmp/tweet-body.txt, .tmp/tweet-media.json
 */

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { loadForPlaywright } = require("../lib/cookies");

const ROOT = path.resolve(__dirname, "../..");
const TMP = path.join(ROOT, ".tmp");

const url = process.argv[2] || "https://x.com";

(async () => {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 1,
  });

  // Load cookies if available (works without them, but may hit login walls)
  const cookies = loadForPlaywright("x-cookies.json");
  if (cookies.length) {
    await context.addCookies(cookies);
  } else {
    console.error("WARN: No x-cookies.json found — browsing without auth");
  }

  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });

  try {
    await page.waitForSelector("article", { timeout: 15000 });
  } catch (e) {
    console.error("No article found — page may not have loaded correctly");
  }

  await page.waitForTimeout(3000);

  // Save screenshot
  fs.mkdirSync(TMP, { recursive: true });
  const screenshotPath = path.join(TMP, "tweet.png");
  await page.screenshot({ path: screenshotPath });
  console.log(`SCREENSHOT:${screenshotPath}`);

  // Extract tweet text — main tweet only
  const { body, fullContent } = await page.evaluate(() => {
    const article = document.querySelector("article");
    if (!article)
      return { body: "", fullContent: document.body.innerText.slice(0, 3000) };

    const fullContent = article.innerText;
    const tweetTextEls = article.querySelectorAll('[data-testid="tweetText"]');
    if (tweetTextEls.length) {
      const body = Array.from(tweetTextEls)
        .map((el) => el.innerText)
        .join("\n\n");
      return { body, fullContent };
    }

    return { body: "", fullContent };
  });

  const bodyPath = path.join(TMP, "tweet-body.txt");
  fs.writeFileSync(bodyPath, body);
  console.log(`BODY:${bodyPath}`);
  console.log("CONTENT:\n", fullContent.slice(0, 5000));

  // Extract raw media URLs from the tweet
  const mediaUrls = await page.evaluate(() => {
    const article = document.querySelector("article");
    if (!article) return [];
    const urls = [];
    article
      .querySelectorAll('img[src*="pbs.twimg.com/media"]')
      .forEach((img) => {
        let src = img.src;
        if (!src.includes("name=orig") && !src.includes("name=large")) {
          try {
            const u = new URL(src);
            u.searchParams.set("name", "large");
            src = u.toString();
          } catch {}
        }
        urls.push({ type: "image", url: src });
      });
    article.querySelectorAll("video source, video[src]").forEach((el) => {
      const src = el.src || el.getAttribute("src");
      if (src && src.startsWith("http")) urls.push({ type: "video", url: src });
    });
    article
      .querySelectorAll('video[poster*="tweet_video_thumb"]')
      .forEach((el) => {
        const src = el.src || el.querySelector("source")?.src;
        if (src) urls.push({ type: "gif", url: src });
      });
    return urls;
  });

  const mediaPath = path.join(TMP, "tweet-media.json");
  fs.writeFileSync(mediaPath, JSON.stringify(mediaUrls, null, 2));
  console.log(`MEDIA_FILE:${mediaPath}`);
  if (mediaUrls.length) {
    console.log("MEDIA_URLS:" + JSON.stringify(mediaUrls));
  }

  await browser.close();
})();
