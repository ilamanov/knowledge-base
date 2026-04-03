/**
 * Fetch tweet data via the Twitter/X API v2.
 * Usage: node scripts/twitter/fetch.js <tweet-url-or-id>
 *
 * Requires: X_BEARER_TOKEN (from .env or environment)
 * If not set, exits with code 2 (so the caller can fall back to browse.js).
 *
 * Outputs (files in .tmp/):
 *   tweet-body.txt, tweet-media.json, tweet-data.json
 *
 * Outputs (stdout):
 *   BODY:<path>, MEDIA_FILE:<path>, DATA_FILE:<path>
 *   AUTHOR:@handle, AUTHOR_NAME:, CREATED_AT:, MEDIA_URLS:[...]
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const ROOT = path.resolve(__dirname, "../..");
const TMP = path.join(ROOT, ".tmp");

// Load token from env or .env
let TOKEN = process.env.X_BEARER_TOKEN;
if (!TOKEN) {
  const envPath = path.join(ROOT, ".env");
  if (fs.existsSync(envPath)) {
    const match = fs
      .readFileSync(envPath, "utf8")
      .match(/^X_BEARER_TOKEN=(.+)$/m);
    if (match) TOKEN = match[1].trim();
  }
}
if (!TOKEN) {
  console.error("X_BEARER_TOKEN not set — use scripts/twitter/browse.js instead");
  process.exit(2);
}

const input = process.argv[2];
if (!input) {
  console.error("Usage: node scripts/twitter/fetch.js <tweet-url-or-id>");
  process.exit(1);
}

const idMatch = input.match(/status\/(\d+)/);
const tweetId = idMatch ? idMatch[1] : input.replace(/\D/g, "");

function httpsGet(url, headers) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers }, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(body));
        } else {
          reject(new Error(`API ${res.statusCode}: ${body.slice(0, 500)}`));
        }
      });
    });
    req.on("error", reject);
  });
}

async function main() {
  fs.mkdirSync(TMP, { recursive: true });

  const params = new URLSearchParams({
    "tweet.fields": "created_at,author_id,text,note_tweet,attachments",
    expansions: "author_id,attachments.media_keys",
    "user.fields": "username,name",
    "media.fields":
      "media_key,type,url,preview_image_url,width,height,duration_ms",
  });

  const url = `https://api.x.com/2/tweets/${tweetId}?${params}`;
  const data = await httpsGet(url, { Authorization: `Bearer ${TOKEN}` });

  if (!data.data) {
    console.error("Tweet not found");
    process.exit(1);
  }

  const tweet = data.data;
  const users = data.includes?.users || [];
  const mediaItems = data.includes?.media || [];

  const author = users.find((u) => u.id === tweet.author_id);
  const authorHandle = author?.username ? `@${author.username}` : null;
  const authorName = author?.name || null;

  const body = (tweet.note_tweet?.text || tweet.text || "").trim();

  const mediaKeys = tweet.attachments?.media_keys || [];
  const mediaByKey = new Map(mediaItems.map((m) => [m.media_key, m]));

  const mediaUrls = [];
  for (const key of mediaKeys) {
    const m = mediaByKey.get(key);
    if (!m) continue;

    let type, mediaUrl;
    if (m.type === "photo") {
      type = "image";
      mediaUrl = m.url;
      if (mediaUrl && !mediaUrl.includes("name=")) {
        mediaUrl += (mediaUrl.includes("?") ? "&" : "?") + "name=large";
      }
    } else if (m.type === "video") {
      type = "video";
      mediaUrl = m.preview_image_url || null;
    } else if (m.type === "animated_gif") {
      type = "gif";
      mediaUrl = m.preview_image_url || null;
    } else {
      continue;
    }

    if (mediaUrl) {
      const entry = { type, url: mediaUrl };
      if (m.width) entry.width = m.width;
      if (m.height) entry.height = m.height;
      if (m.duration_ms) entry.durationMs = m.duration_ms;
      mediaUrls.push(entry);
    }
  }

  const bodyPath = path.join(TMP, "tweet-body.txt");
  const mediaPath = path.join(TMP, "tweet-media.json");
  const dataPath = path.join(TMP, "tweet-data.json");

  fs.writeFileSync(bodyPath, body);
  fs.writeFileSync(mediaPath, JSON.stringify(mediaUrls, null, 2));

  const fullData = {
    id: tweet.id,
    body,
    authorHandle,
    authorName,
    createdAt: tweet.created_at || null,
    mediaUrls,
    hasVideo: mediaUrls.some((m) => m.type === "video"),
    hasImages: mediaUrls.some((m) => m.type === "image"),
    mediaCount: mediaUrls.length,
  };
  fs.writeFileSync(dataPath, JSON.stringify(fullData, null, 2));

  console.log(`BODY:${bodyPath}`);
  console.log(`MEDIA_FILE:${mediaPath}`);
  console.log(`DATA_FILE:${dataPath}`);
  if (authorHandle) console.log(`AUTHOR:${authorHandle}`);
  if (authorName) console.log(`AUTHOR_NAME:${authorName}`);
  if (tweet.created_at) console.log(`CREATED_AT:${tweet.created_at}`);
  if (mediaUrls.length) console.log(`MEDIA_URLS:${JSON.stringify(mediaUrls)}`);
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
