# Knowledge Base

A tool for your AI agent to maintain a personal knowledge base on your behalf. You send links and notes to your agent, and it handles everything — analyzing the content, filing it into the right category, and archiving it offline. Over time it learns your preferences through corrections.

This is not a standalone app. It's a capability you give to your AI agent (e.g. via [OpenClaw](https://openclaw.com)). The agent uses the scripts, data files, and task instructions in this repo to organize your content autonomously.

## What your agent does with this

- **Saves links** — tweets, Instagram posts/reels, YouTube videos, articles, any URL. Extracts text, author, media, and metadata.
- **Saves notes** — plain text thoughts, ideas, snippets. No URL needed.
- **Categorizes automatically** — files items into nested compartments (e.g. `AI Prompts/Realistic Faces`). Learns from your corrections.
- **Archives offline** — screenshots, downloaded videos, full-page snapshots so content survives even if the original link dies.
- **Answers questions** — searches across everything you've saved by topic, date, tag, or compartment.
- **Builds visualizations** — generates on-demand HTML dashboards, galleries, and charts from your data.

## How it works

### Setup

Copy the contents of [`setup-instructions.md`](setup-instructions.md) and paste it to your agent. It will clone this repo, install dependencies, and configure itself. The agent will also ask if you want to set up optional authentication for Twitter/Instagram (improves extraction quality but not required).

### Task specification

The full task specification lives in [`TASK.md`](TASK.md) — data formats, workflows, scripts, categorization rules, error handling, and all the rules the agent must follow. The agent reads this file to understand how to do its job.

## Project structure

```
knowledge-base/
  TASK.md             # Full task specification for the agent.
  items.json          # Main index of all saved items.
  log.csv             # Append-only safety log.
  rules.md            # Categorization rules (grows over time).
  serve-views.js      # Local visualization server.
  auth/               # Optional credentials (gitignored).
  scripts/            # Content extraction scripts.
    twitter/          # Twitter/X API + browser scraping.
    instagram/        # Instagram posts, carousels, reels.
    browse.js         # Generic headless page fetch.
    check-duplicate.js
    lib/cookies.js    # Shared cookie helpers.
  archives/           # Offline content snapshots (created automatically).
  views/              # HTML visualizations (created on demand).
```

## License

MIT
