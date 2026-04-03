/**
 * Scrape an Instagram carousel post.
 * Usage: node scripts/instagram/carousel.js <url> [outDir]
 *
 * Optional: auth/ig-cookies.json for authenticated access.
 * Without cookies, Instagram will likely show a login wall.
 *
 * Outputs slides to outDir (default: .tmp/carousel-<timestamp>/)
 */

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const { loadForPlaywright } = require("../lib/cookies");

const ROOT = path.resolve(__dirname, "../..");
const url = process.argv[2];
const outDir =
  process.argv[3] || path.join(ROOT, ".tmp", `carousel-${Date.now()}`);

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    viewport: { width: 1280, height: 900 },
    deviceScaleFactor: 1,
  });

  const cookies = loadForPlaywright("ig-cookies.json");
  if (cookies.length) {
    await context.addCookies(cookies);
  } else {
    console.error("WARN: No ig-cookies.json found — Instagram may require login");
  }

  const page = await context.newPage();
  await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(3000);

  // Extract caption and author from the page
  const { caption, author, authorName } = await page.evaluate(() => {
    const text = document.body.innerText;
    const captionMatch = text.match(/\n([^\n]{10,})\nSee translation/);
    const caption = captionMatch ? captionMatch[1] : "";

    const authorLink = document.querySelector('article header a[href*="/"]');
    let author = "";
    let authorName = "";
    if (authorLink) {
      const href = authorLink.getAttribute("href") || "";
      const match = href.match(/^\/([^/]+)\/?$/);
      if (match) author = match[1];
      authorName = authorLink.textContent?.trim() || "";
    }

    return { caption, author, authorName };
  });

  // Fallback: extract author from URL
  let finalAuthor = author;
  if (!finalAuthor) {
    const urlMatch = url.match(/instagram\.com\/([^/]+)\//);
    if (urlMatch) finalAuthor = urlMatch[1];
  }

  const bodyPath = path.join(outDir, "body.txt");
  fs.writeFileSync(bodyPath, caption);
  console.log(`BODY:${bodyPath}`);
  if (finalAuthor) console.log(`AUTHOR:@${finalAuthor}`);
  if (authorName) console.log(`AUTHOR_NAME:${authorName}`);
  console.log("CAPTION:" + caption);

  const slides = [];
  let slideIndex = 1;

  // Screenshot first slide
  const imgEl = await page.$('article img[src*="instagram"]');
  if (imgEl) {
    const imgPath = path.join(outDir, `slide-${slideIndex}.jpg`);
    const src = await imgEl.getAttribute("src");
    console.log(`SLIDE_${slideIndex}_SRC:${src}`);
    await page.screenshot({ path: imgPath, clip: await imgEl.boundingBox() });
    slides.push(imgPath);
  } else {
    const imgPath = path.join(outDir, `slide-${slideIndex}.jpg`);
    await page.screenshot({ path: imgPath });
    slides.push(imgPath);
  }

  // Click through carousel
  for (let i = 0; i < 10; i++) {
    const nextBtn = await page.$('button[aria-label="Next"]');
    if (!nextBtn) break;
    await nextBtn.click();
    await page.waitForTimeout(1000);
    slideIndex++;
    const imgPath = path.join(outDir, `slide-${slideIndex}.jpg`);
    const img = await page.$('article img[src*="instagram"]');
    if (img) {
      await page.screenshot({ path: imgPath, clip: await img.boundingBox() });
    } else {
      await page.screenshot({ path: imgPath });
    }
    slides.push(imgPath);
  }

  console.log("SLIDES:" + slides.join(","));
  console.log("COUNT:" + slides.length);
  await browser.close();
})();
