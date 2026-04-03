# Knowledge Base — Setup Instructions

I want you to set up a personal knowledge base that automatically organizes links and notes I send you. Clone the repo, read through the task instructions, configure it for this workspace, and from then on you'll handle all the filing.

---

## 1. Clone the repo and read the task instructions

```bash
git clone https://github.com/ilamanov/knowledge-base.git ~/.openclaw/workspace/knowledge-base
```

After cloning, read `~/.openclaw/workspace/knowledge-base/TASK.md` thoroughly — that's your main file. It contains the full task specification: data formats, workflows, scripts, error handling, and all the rules you must follow. You can also skim `README.md` for a high-level overview of the project, but `TASK.md` is what you work from. Everything below assumes you've read and understood it.

---

## 2. Install dependencies

The scripts require **Playwright** for browser-based content extraction. Install it however makes sense for this environment (global, project-level, etc.). Also ensure these are available if possible:

- **yt-dlp** — for downloading Instagram Reels / videos
- **ffmpeg** / **ffprobe** — for extracting keyframes from videos
- **monolith** (optional) — for single-file HTML archival

---

## 3. Update AGENTS.md

Add a section to your `AGENTS.md` (or create it if it doesn't exist) so you remember this capability across context resets:

```markdown
## Knowledge Base

I organize my user's links and notes into compartments. When they send a URL or plain text, I analyze the content, categorize it, and file it away. Over time I learn their preferences through corrections.

**How it works:** When my user sends a link or note, I:
1. Log it to `log.csv` (append-only safety log)
2. Fetch and analyze the content
3. Check `rules.md` for categorization rules
4. Save to `items.json` with summary, tags, and metadata
5. Reply with a one-line confirmation
6. Archive the content offline in the background

**Data directory:** `~/.openclaw/workspace/knowledge-base/`
**Task instructions:** `~/.openclaw/workspace/knowledge-base/TASK.md` — re-read after any context reset.
```

---

## 4. Update MEMORY.md

Add this to your `MEMORY.md` so essential context survives resets:

```markdown
## Knowledge Base

I manage a personal knowledge base at `~/.openclaw/workspace/knowledge-base/`.

### Key files
- `TASK.md` — full task instructions (workflows, schemas, error handling). Re-read after context resets.
- `items.json` — main index of all saved items. Write atomically (temp file + rename). Back up before bulk operations.
- `log.csv` — append-only safety log. Every item gets logged here FIRST. If `items.json` gets corrupted, rebuild from this.
- `rules.md` — categorization rules I've learned over time. **Read this before every save.** It contains explicit rules and learned rules from past corrections. When my user corrects a categorization, I update this file so I don't repeat the mistake.
- `auth/` — optional credentials for Twitter/Instagram (see TASK.md for setup).

### Important rules
- Always log to `log.csv` before doing anything else
- Always read `rules.md` before categorizing
- Never delete items without explicit approval
- Prefer existing compartments over creating new ones
- Keep save confirmations to one line
```

---

## 5. Set up authentication (optional)

Ask me if I want to set up credentials for better content extraction. Everything works without them, but quality is significantly better with authentication:

| Credential | What it improves |
|---|---|
| Twitter/X session cookies | Tweets load reliably instead of hitting login walls |
| Instagram session cookies | Posts, carousels, and reels are accessible |
| X API bearer token | Structured tweet data, full text for long tweets |

If I want to set up cookies, walk me through it:
1. Install the [Cookie-Editor](https://cookie-editor.com/) browser extension.
2. Log into Twitter/X or Instagram in the browser.
3. Click Cookie-Editor → **Export** → **Export as JSON**.
4. Save as `auth/x-cookies.json` or `auth/ig-cookies.json` in the knowledge-base directory.

For the API token, I'll set `X_BEARER_TOKEN=...` in a `.env` file in the knowledge-base root.

---

## 6. Confirm setup

Once everything is in place, let me know the knowledge base is ready and what I can do with it:
- Send you any URL or text and you'll organize it
- Ask questions about my saved content
- Request visualizations of my data
- Correct your categorization and you'll learn from it

Start the visualization server with `node serve-views.js` if I want to browse my collection visually.
