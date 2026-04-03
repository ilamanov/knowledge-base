/**
 * Download and analyze an Instagram Reel.
 * Usage: node scripts/instagram/reel.js <url>
 *
 * Optional: auth/ig-cookies.json for authenticated access.
 * Without cookies, yt-dlp may fail on private/restricted reels.
 *
 * - Downloads video via yt-dlp
 * - Extracts 5 key frames with ffmpeg
 * - Prints frame paths and caption for analysis
 * Outputs to: .tmp/reel-<timestamp>/
 */

const { execSync, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { ensureNetscape } = require("../lib/cookies");

const ROOT = path.resolve(__dirname, "../..");

const url = process.argv[2];
if (!url) {
  console.error("Usage: node scripts/instagram/reel.js <url>");
  process.exit(1);
}

// Try to get cookies, but proceed without them
const cookiesTxt = ensureNetscape("ig-cookies.json");
if (!cookiesTxt) {
  console.error("WARN: No ig-cookies.json found — downloading without auth");
}

// Create .tmp dir
const reelId = "reel-" + Date.now();
const outDir = path.join(ROOT, ".tmp", reelId);
fs.mkdirSync(outDir, { recursive: true });

const videoPath = path.join(outDir, "video.mp4");

// Download with yt-dlp
console.log("Downloading reel...");
const dlArgs = [
  "--output", videoPath,
  "--format", "mp4/best",
  "--no-playlist",
];
if (cookiesTxt) dlArgs.push("--cookies", cookiesTxt);
dlArgs.push(url);

const dl = spawnSync("yt-dlp", dlArgs, { stdio: "pipe", encoding: "utf8" });

if (dl.status !== 0) {
  console.error("yt-dlp error:", dl.stderr?.slice(0, 500));
  process.exit(1);
}

// Get video duration
let duration = 30;
try {
  const probe = execSync(
    `ffprobe -v quiet -show_entries format=duration -of csv=p=0 "${videoPath}"`,
  )
    .toString()
    .trim();
  duration = parseFloat(probe) || 30;
} catch {}

// Extract 5 evenly-spaced frames
console.log(`Duration: ${duration}s — extracting frames...`);
const frames = [];
const count = 5;
for (let i = 0; i < count; i++) {
  const t = (duration / (count + 1)) * (i + 1);
  const framePath = path.join(outDir, `frame-${i + 1}.jpg`);
  execSync(
    `ffmpeg -ss ${t.toFixed(2)} -i "${videoPath}" -frames:v 1 -q:v 2 "${framePath}" -y 2>/dev/null`,
  );
  frames.push(framePath);
}

// Get metadata via yt-dlp (caption, author, duration, etc.)
let caption = "";
let author = "";
let authorName = "";
let durationMs = null;
try {
  const metaArgs = ["--dump-json", "--no-playlist"];
  if (cookiesTxt) metaArgs.push("--cookies", cookiesTxt);
  metaArgs.push(url);

  const meta = spawnSync("yt-dlp", metaArgs, { stdio: "pipe", encoding: "utf8" });
  const info = JSON.parse(meta.stdout);
  caption = (info.description || "").trim();
  const uid =
    info.uploader_id && !/^\d+$/.test(info.uploader_id)
      ? info.uploader_id
      : null;
  author = uid || info.channel_id || info.uploader || info.channel || "";
  authorName = info.uploader || info.channel || "";
  if (/^\d+$/.test(author)) author = "";
  if (info.duration) durationMs = Math.round(info.duration * 1000);

  const metaPath = path.join(outDir, "metadata.json");
  fs.writeFileSync(metaPath, JSON.stringify(info, null, 2));
} catch {}

// Fallback: extract author from URL
if (!author) {
  const urlMatch = url.match(/instagram\.com\/([^/]+)\//);
  if (urlMatch) author = urlMatch[1];
}

const bodyPath = path.join(outDir, "body.txt");
fs.writeFileSync(bodyPath, caption);
console.log(`BODY:${bodyPath}`);
if (author) console.log(`AUTHOR:@${author.replace(/^@/, "")}`);
if (authorName) console.log(`AUTHOR_NAME:${authorName}`);
if (durationMs) console.log(`DURATION_MS:${durationMs}`);
console.log(`FRAMES:${frames.join(",")}`);
console.log(`CAPTION:${caption}`);
console.log(`OUTDIR:${outDir}`);
