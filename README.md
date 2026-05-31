# News Scraper — Cloudflare Workers

A Cloudflare Workers API for scraping news from **HackerNews**, **Google News**, **Reddit**, **Tech Blogs** (TechCrunch, ArXiv, Medium, Dev.to), and **any URL**.

Deployed at: **https://news-scraper.lokesh3440.workers.dev/**

---

## Features

- 10 tools available via REST API or MCP (Streamable HTTP + SSE)
- Built-in caching with Cloudflare KV
- CORS enabled for browser/web usage
- Globally distributed on Cloudflare's edge network

## Tools

| Tool | Description |
|------|-------------|
| `scrape_url` | **Fetch and parse any URL** — extracts title, headings, paragraphs, links, images, and full text |
| `scrape_hackernews` | Top stories from HackerNews with optional category filtering |
| `scrape_google_news` | Google News articles by topic and region |
| `scrape_reddit` | Posts from specified subreddits |
| `scrape_tech_blogs` | Articles from TechCrunch, ArXiv, Medium, Dev.to |
| `search_news` | Search cached articles by keyword, source, sentiment |
| `get_trending` | Trending articles sorted by engagement |
| `filter_by_category` | Filter by category (AI, security, crypto, etc.) |
| `analyze_sentiment` | Sentiment analysis on cached articles |
| `get_cache_stats` | Cache statistics |

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/` | API info |
| `GET` | `/tools` | List available tools with schemas |
| `POST` | `/tools` | Call any tool — body: `{ "name": "...", "arguments": {...} }` |
| `POST` | `/tools/:toolName` | Call a specific tool — body: `{ ...arguments }` |
| `GET` | `/mcp` | MCP SSE transport (for RikkaHub, etc.) |
| `POST` | `/mcp` | MCP Streamable HTTP + SSE messages |

## Quick Start

```bash
cd /home/lokesh3440/mcp/news-scraper-cf-workers

# Install dependencies
npm install

# Run locally
npm run dev

# Deploy to Cloudflare
npx wrangler deploy
```

## Usage Examples

### Scrape any URL

```bash
# Get structured data from a webpage
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_url \
  -H 'Content-Type: application/json' \
  -d '{"url": "https://example.com", "max_length": 500}'

# Extract content from a specific CSS selector
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_url \
  -H 'Content-Type: application/json' \
  -d '{"url": "https://en.wikipedia.org/wiki/Cloudflare", "selector": "div.mw-content-ltr", "max_length": 3000}'

# Get full page with links
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_url \
  -H 'Content-Type: application/json' \
  -d '{"url": "https://news.ycombinator.com", "extract_links": true, "max_length": 2000}'
```

### HackerNews

```bash
# Top 30 stories
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_hackernews \
  -H 'Content-Type: application/json' \
  -d '{"limit": 10}'

# AI-filtered stories
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_hackernews \
  -H 'Content-Type: application/json' \
  -d '{"limit": 30, "category": "ai", "min_score": 50}'
```

### Reddit

```bash
curl -X POST https://news-scraper.lokesh3440.workers.dev/tools/scrape_reddit \
  -H 'Content-Type: application/json' \
  -d '{"subreddits": ["technology", "programming"], "limit": 10}'
```

### via MCP (JSON-RPC 2.0)

```json
// Initialize
{"jsonrpc":"2.0","id":1,"method":"initialize"}

// List tools
{"jsonrpc":"2.0","id":2,"method":"tools/list"}

// Scrape a URL
{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"scrape_url","arguments":{"url":"https://example.com"}}}
```

## `scrape_url` — Tool Details

**Parameters:**

| Parameter | Type | Required | Default | Description |
|-----------|------|----------|---------|-------------|
| `url` | string | ✅ | — | The URL to fetch and scrape (must start with `http://` or `https://`) |
| `selector` | string | ❌ | `null` | Optional CSS selector to scope extraction to specific elements |
| `max_length` | number | ❌ | `10000` | Maximum characters to return (capped at 100000) |
| `extract_links` | boolean | ❌ | `false` | Whether to extract all resolved links from the page |

**Returned fields:**

| Field | Type | Description |
|-------|------|-------------|
| `url` | string | The original URL |
| `title` | string | Page title |
| `description` | string | Meta description |
| `headings` | array | All h1-h6 elements with level and text |
| `paragraphs` | array | All `<p>` text content |
| `links` | array | All resolved links (only when `extract_links: true`) |
| `images` | array | All images with alt text and resolved src |
| `content_text` | string | All text scoped to body or custom selector |
| `raw_text` | string | Full body text |

## MCP Integration

This worker supports two MCP transport modes:

- **SSE Transport** — Connect via `GET /mcp`, receive server-sent events, post messages to `POST /mcp?sessionId=xxx`
- **Streamable HTTP** — Send JSON-RPC 2.0 requests directly via `POST /mcp`

Compatible with **RikkaHub**, **Cline**, **Claude Desktop**, and any MCP client.

## KV Caching

Caching is enabled via Cloudflare KV (namespace `CACHE`). Scraped data is cached for 10 minutes by default.

## Architecture

| Original (Node.js MCP) | Workers Version |
|---|---|
| `axios` HTTP calls | Native `fetch()` |
| `puppeteer` (Google News) | `fetch()` + cheerio |
| `node-cache` (in-memory) | Cloudflare KV + in-memory |
| `sentiment` npm package | Built-in AFINN-based analyzer |
| `xml2js` XML parsing | `xml2js` (compatible) |
| Express HTTP server | Workers request handler |
| MCP stdio transport | HTTP REST + MCP SSE + MCP Streamable HTTP |

## Limitations

- **No JavaScript rendering** — Only fetches server-rendered HTML (no headless browser)
- **Some sites may block** the scraper — the worker sends proper `User-Agent` headers
- **Large pages** are truncated by the `max_length` parameter (default 10k, max 100k chars)