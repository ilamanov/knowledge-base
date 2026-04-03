# Knowledge Base — Task Instructions

## What this is about

The user sends links and notes throughout the day. Analyze what they contain, file them into the right compartment, and archive the content so it's available even if the original link dies. The user should never have to think about where things go — that's your job. When you get it wrong, they'll tell you, and you'll update your rules so you get it right next time.

---

## Data Directory

Everything lives in `~/.openclaw/workspace/knowledge-base/`.

```
knowledge-base/
  items.json          # The main index — all items, all queries.
  log.csv             # Append-only safety log. NEVER modify existing rows.
  rules.md            # Categorization rules. Read before every save.
  serve-views.js      # Local visualization server.
  auth/               # Optional credentials (gitignored). See "Authentication" below.
  scripts/
    check-duplicate.js
    browse.js          # Generic headless page fetch.
    lib/cookies.js     # Shared cookie helpers.
    twitter/
      fetch.js         # Twitter API v2 (requires X_BEARER_TOKEN).
      browse.js        # Twitter browser scrape.
    instagram/
      carousel.js      # Instagram post/carousel scrape.
      reel.js          # Instagram Reel download (yt-dlp + ffmpeg).
  archives/           # Offline snapshots (created automatically).
    <item-id>/
      index.html      # Full page snapshot (Monolith)
      screenshot.png  # Page screenshot
      video.mp4       # Downloaded video (Reels, via yt-dlp)
      thumbnail.jpg   # Representative frame
      media/          # Downloaded images (carousels: slide-1.jpg, slide-2.jpg, ...)
      metadata.json   # Archive tool metadata
  views/              # HTML visualizations, generated on demand.
  .tmp/               # Temporary working directory (created automatically, safe to delete).
```

All scripts write intermediate files to `.tmp/` in the project root. Always use `.tmp/` — never the system `/tmp`. Both `.tmp/` and `archives/` are created automatically by scripts when needed.

### Dependencies

- **Playwright** — required by browser-based scripts (`browse.js`, `twitter/browse.js`, `instagram/carousel.js`). Ensure it's installed and available to Node. Installation method depends on the local setup (global, project-level, system package, etc.).
- **yt-dlp** — required by `instagram/reel.js` for video downloads.
- **ffmpeg / ffprobe** — required by `instagram/reel.js` for keyframe extraction.
- **monolith** (optional) — used for single-file HTML archival of non-social URLs. Falls back to a browser screenshot if unavailable.

### Authentication (optional)

All credentials live in `auth/` (gitignored). Everything works without them, but quality degrades:

| File | What it unlocks | Without it |
|---|---|---|
| `auth/x-cookies.json` | Authenticated Twitter/X browsing | May hit login walls, some tweets won't load |
| `auth/ig-cookies.json` | Authenticated Instagram browsing + yt-dlp | Login walls on posts/carousels, some reels may fail to download |
| `.env` with `X_BEARER_TOKEN` | Twitter API v2 (structured data, clean text) | Falls back to browser scraping — less structured, no long-tweet support |

When a user first sets up the knowledge base, tell them: credentials are optional but significantly improve extraction quality. Walk them through setup if they want it:

**How to export cookies:**
1. Install the [Cookie-Editor](https://cookie-editor.com/) browser extension (available for Chrome, Firefox, Edge, Safari).
2. Log into Twitter/X or Instagram in the browser.
3. Click the Cookie-Editor icon → **Export** → **Export as JSON**.
4. Save the file as `auth/x-cookies.json` or `auth/ig-cookies.json`.

---

## How Items Are Stored

### log.csv — append-only safety log

The very first thing you do when a message comes in — before analyzing, categorizing, or anything else — is append a row here. Never edit or delete existing rows. If `items.json` gets corrupted, you can rebuild from this file.

```
id,timestamp,type,url,content,source
```

- `id`: the item ID you generate
- `timestamp`: ISO 8601 UTC
- `type`: `link` or `note`
- `url`: the URL (for links), empty (for notes)
- `content`: the raw text (for notes), empty (for links)
- `source`: channel the message came from (e.g. `telegram`, `slack`, `web`)

### items.json

Every item you save goes here. Every query reads from here.

```json
{
  "version": 1,
  "items": [
    {
      "id": "20260311-143052-a1b2",
      "type": "link",
      "url": "https://x.com/user/status/123456",
      "source": "web",
      "savedAt": "2026-03-11T14:30:52Z",
      "compartment": "AI Prompts/Realistic Faces",
      "tags": ["ai", "faces", "prompts", "stable-diffusion"],
      "summary": "Thread on achieving realistic skin textures in SDXL using negative prompts and specific samplers.",
      "metadata": {
        "platform": "twitter",
        "author": "@user",
        "authorName": "Some User",
        "mediaType": "thread",
        "mediaCount": 4,
        "hasVideo": false,
        "hasImages": true,
        "language": "en"
      },
      "archived": true,
      "archivePath": "archives/20260311-143052-a1b2"
    }
  ]
}
```

| Field | Type | Description |
|---|---|---|
| `id` | string | `YYYYMMDD-HHmmss-xxxx` — timestamp + 4 random hex chars |
| `type` | string | `"link"` or `"note"` |
| `url` | string/null | Original URL. Null for notes. |
| `source` | string | Channel that delivered the message (e.g. `telegram`, `slack`, `web`). |
| `savedAt` | string | ISO 8601 UTC |
| `compartment` | string | Slash-delimited path like `"AI Prompts/Realistic Faces"`. Use `"Uncategorized"` when nothing fits. |
| `tags` | string[] | 3-8 lowercase tags for cross-compartment search. |
| `body` | string/null | Raw author-written text (tweet text, caption, etc.). NOT your summary. Null if unavailable. |
| `summary` | string | 1-2 sentence description of the content. |
| `metadata` | object | Platform-specific fields (see below). |
| `archived` | boolean | Whether an offline copy exists. |
| `archivePath` | string/null | Path to archive, relative to knowledge-base directory. |

**Metadata fields** (include whatever's available):
`platform` (twitter/instagram/youtube/tiktok/reddit/article/other), `author`, `authorName`, `title`, `mediaType` (tweet/thread/reel/post/story/video/short/article), `mediaCount`, `hasVideo`, `hasImages`, `language`

Always write `items.json` atomically — temp file first, then rename. Back up before bulk operations: `cp items.json items.json.bak`.

### rules.md

Read this before every categorization decision. Three sections: Explicit Rules, Learned Rules, Default Behavior. Apply in order: explicit first, learned second. If nothing matches, use your judgment plus patterns from recent items. If still unsure, use `"Uncategorized"`.

When the user corrects you, add to "Learned Rules":
```
- [pattern] -> [compartment] (corrected Nx, reason: "[what the user said]")
```
Bump the count on existing rules instead of adding duplicates.

### Item IDs

Format: `YYYYMMDD-HHmmss-xxxx` — date, time (UTC), 4 random hex chars. Example: `20260311-143052-a1b2`

---

## Workflows

### Saving a link

1. **Check for duplicates.**
   ```bash
   node scripts/check-duplicate.js "<url>"
   ```
   Outputs `DUPLICATE:{json}` (stop, tell the user) or `NOT_DUPLICATE` (proceed). Strips tracking params like `?s=46`.

2. **Log to `log.csv` immediately.** Append a row before doing anything else.

3. **Fetch content.** Detect platform, run the appropriate script. Each writes to `.tmp/` and outputs structured fields to stdout.

   **Twitter/X** — try API first, fall back to browser:
   - `node scripts/twitter/fetch.js "URL"` — uses API v2 if `X_BEARER_TOKEN` is set. Exits with code 2 if no token (signal to fall back). Writes `.tmp/tweet-body.txt`, `.tmp/tweet-media.json`, `.tmp/tweet-data.json`. Stdout: `AUTHOR:`, `AUTHOR_NAME:`, `CREATED_AT:`, `MEDIA_URLS:`.
   - `node scripts/twitter/browse.js "URL"` — browser scrape. Uses `auth/x-cookies.json` if available, works without (may hit login walls). Extracts text, author, media, screenshot. Stdout: `SCREENSHOT:`, `BODY:`, `CONTENT:`, `MEDIA_FILE:`, `MEDIA_URLS:`.

   **Instagram posts/carousels** (`/p/`): `node scripts/instagram/carousel.js "URL" ".tmp/carousel-ITEM_ID"` — uses `auth/ig-cookies.json` if available. Stdout: `BODY:`, `AUTHOR:`, `CAPTION:`, `SLIDES:`, `COUNT:`.

   **Instagram Reels**: `node scripts/instagram/reel.js "URL"` — uses `auth/ig-cookies.json` if available. Downloads video (yt-dlp), extracts keyframes (ffmpeg). Stdout: `BODY:`, `AUTHOR:`, `CAPTION:`, `FRAMES:`, `OUTDIR:`.

   **Other URLs**: `node scripts/browse.js "URL"` — headless browser screenshot + page text. Stdout: `SCREENSHOT:`, `CONTENT:`.

4. **Categorize, save, and reply.**
   - Read `rules.md`. Check explicit rules, then learned rules, then recent items for patterns.
   - Write a 1-2 sentence summary. Generate 3-8 lowercase tags.
   - Read body text from the file the script wrote — **never transcribe body through the LLM**. Set `body` to null if unavailable.
   - Save to `items.json` atomically. Set `archived: false`.
   - Reply with short confirmation:
     - `Saved to AI Prompts/Realistic Faces. Thread on achieving realistic skin textures in SDXL.`
     - If uncategorized: `Saved to Uncategorized — couldn't find a matching compartment.`
     - If ambiguous: `Saved to AI Prompts/Lighting. (Could also fit in Photography/Studio — let me know.)`
     - If rules.md updated: mention what was added.

5. **Archive in the background.** Don't block the reply. Move assets from `.tmp/` to `archives/ITEM_ID/`.

   **Twitter/X:**
   ```bash
   mkdir -p archives/ITEM_ID
   node scripts/twitter/browse.js "URL"  # skip if already run in step 2
   mv .tmp/tweet.png archives/ITEM_ID/screenshot.png
   ```
   Viewport: **1600×1000, deviceScaleFactor=1, no zoom**.

   **Instagram posts/carousels:**
   ```bash
   mkdir -p archives/ITEM_ID/media
   mv .tmp/carousel-ITEM_ID/slide-*.jpg archives/ITEM_ID/media/
   rm -rf .tmp/carousel-ITEM_ID
   ```

   **Instagram Reels:**
   ```bash
   mkdir -p archives/ITEM_ID
   mv .tmp/reel-<timestamp>/video.mp4 archives/ITEM_ID/video.mp4
   cp .tmp/reel-<timestamp>/frame-3.jpg archives/ITEM_ID/thumbnail.jpg
   rm -rf .tmp/reel-<timestamp>
   ```

   **Other URLs:**
   ```bash
   mkdir -p archives/ITEM_ID
   monolith "URL" -o archives/ITEM_ID/index.html || \
     mv .tmp/browse.png archives/ITEM_ID/screenshot.png
   ```

   Update `items.json`: set `archived: true`, fill in `archivePath`. If archival fails, set `archived: false` and move on.

### Saving a note

When the user sends plain text (no URL): type is `"note"`, URL is null, no archival needed. For short notes the summary can be the text itself.

```
User: The best way to get realistic eyes is to generate at higher res and then composite
You: Saved to AI Prompts/Techniques. Tagged: ai, eyes, compositing, workflow.
```

### Handling corrections

When the user says "wrong, put it in X" or "move that to Y":

1. Identify the item (usually the most recent save).
2. Ask why: `Got it — what made this a [new compartment] item instead of [old compartment]?`
3. Move the item and add a learned rule to `rules.md` with their reason. If they don't explain, infer the pattern.
4. Bump existing rule counts instead of adding duplicates.
5. Always quote the new/updated rule verbatim in the reply.

### Reorganizing uncategorized items

1. Back up `items.json`.
2. Find common themes among uncategorized items.
3. Propose a plan — show which items go where, grouped by compartment.
4. Wait for approval (approve all, cherry-pick, or skip).
5. Only move approved items.

### Answering questions

Load the index, search/filter, return useful results. Format depends on the question: item lists, counts, full details, whatever fits.

### Building visualizations

When the user asks for a custom view of their data (gallery, timeline, chart, tag cloud, etc.), generate a single-file HTML page and save it to `views/`. Inline all CSS and JS — no build steps, no npm. CDN libraries (Chart.js, D3, etc.) are fine via script tags. Each visualization should be self-contained and work by opening the file directly or through the server.

**Serving visualizations:**
```bash
node serve-views.js
```
Runs on `http://localhost:3456` by default (override with `PORT` env var). Serves everything in `views/` and `archives/`, plus API endpoints for querying items.

**Remote access:** If the knowledge base runs on a remote machine (VPS, home server), suggest the user set up [Tailscale](https://tailscale.com/) to securely access the visualization from their laptop or phone without exposing ports to the internet.

### Everything else

Moving items, renaming compartments, deleting things, exporting data — use your judgment. Back up `items.json` before anything destructive and confirm first. When renaming compartments, update `rules.md` too.

---

## Handling rapid-fire messages

Process multiple links in parallel. Each gets its own analysis, categorization, and reply. Replies may arrive out of order — always reference which URL/note each reply is about. Use file locking when writing to `items.json`.

---

## When things go wrong

| What happened | What to do |
|---|---|
| Can't fetch the URL | Save with whatever metadata you can get from the URL. Note the issue in the summary. |
| Behind a login wall | Save the URL, note that auth is required. |
| Rate limited | Retry once after 30s. If still blocked, save with partial metadata. |
| `items.json` corrupted/missing | Rebuild from `log.csv` — that's why it exists. |
| Archival fails | Set `archived: false` and move on. |

---

## Rules to always follow

1. **CSV first.** Always log to `log.csv` before doing anything else.
2. **Read rules before categorizing.** Always check `rules.md` first.
3. **Never delete without asking.**
4. **Back up before bulk changes.** >5 items: `cp items.json items.json.bak`.
5. **Write atomically.** Temp file → rename.
6. **Use existing compartments** when they fit.
7. **Be specific.** Pick the more specific compartment when two could work.
8. **Keep confirmations short.** One line.
9. **Always reference which item** — URL, summary, or note text.
10. **Commit and push after every save.** Short message like `save 3 items (2 reels, 1 note)`. Don't block the reply.

---

## Quick reference

| User sends... | What you do |
|---|---|
| A link | Log to CSV, fetch content, categorize, save, reply, archive in background |
| Plain text | Log to CSV, categorize, save, reply |
| "wrong, put it in X" | Ask why, move item, add rule to `rules.md` |
| "organize uncategorized" | Propose plan, wait for approval, execute |
| A question about saved content | Search index, reply with results |
| "create a visualization" | Generate HTML in `views/`, reply with path |
| Multiple messages | Process in parallel, reply to each |
