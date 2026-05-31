/**
 * News Scraper — Cloudflare Workers API
 *
 * Supports THREE transport modes:
 *   1. REST API   — GET /, GET /tools, POST /tools, POST /tools/:toolName
 *   2. MCP SSE    — GET /mcp (SSE), POST /mcp (messages) — for RikkaHub, etc.
 *   3. MCP HTTP   — POST /mcp with JSON-RPC body — for Streamable HTTP clients
 */

import type { Env, Article, ToolDefinition, ToolCallResponse } from "./types";
import { scrapeHackerNews } from "./services/hackerNewsScraper";
import { scrapeGoogleNews } from "./services/googleNewsScraper";
import { scrapeReddit } from "./services/redditScraper";
import { scrapeTechBlogs } from "./services/techBlogScraper";
import { scrapeUrl } from "./services/genericScraper";
import { searchArticles, getTrending } from "./services/searchService";
import { getCategory, getCategories } from "./utils/categoryFilter";
import { analyzeBatch } from "./utils/sentimentAnalyzer";
import {
  cacheSet,
  cacheGet,
  cacheGetAll,
  cacheGetStats,
} from "./utils/cacheManager";

// ─── Tool definitions ───────────────────────────────────────────────────

const TOOLS: ToolDefinition[] = [
  {
    name: "scrape_hackernews",
    description: "Scrape HackerNews for top stories with optional category filtering",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Number of stories to fetch (default: 30, max: 100)", default: 30 },
        category: { type: "string", description: "Optional category filter (e.g., 'ai', 'security', 'crypto', 'startups')" },
        min_score: { type: "number", description: "Minimum score for stories (default: 0)", default: 0 },
      },
      required: [],
    },
  },
  {
    name: "scrape_google_news",
    description: "Scrape Google News for articles on specific topics",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "News topic to search for" },
        limit: { type: "number", description: "Number of articles to fetch (default: 20, max: 100)", default: 20 },
        region: { type: "string", description: "Region code (e.g., 'US', 'GB', 'IN'; default: 'US')", default: "US" },
      },
      required: ["query"],
    },
  },
  {
    name: "scrape_reddit",
    description: "Scrape Reddit posts from specified subreddits",
    inputSchema: {
      type: "object",
      properties: {
        subreddits: { type: "array", items: { type: "string" }, description: "List of subreddit names" },
        limit: { type: "number", description: "Number of posts per subreddit (default: 25, max: 100)", default: 25 },
        sort: { type: "string", enum: ["hot", "top", "new"], description: "Sort order (default: 'hot')", default: "hot" },
      },
      required: ["subreddits"],
    },
  },
  {
    name: "scrape_tech_blogs",
    description: "Scrape articles from tech blogs (TechCrunch, ArXiv, Medium, Dev.to)",
    inputSchema: {
      type: "object",
      properties: {
        sources: { type: "array", items: { type: "string" }, description: "Blog sources (e.g., ['techcrunch', 'arxiv', 'medium', 'devto'])" },
        limit: { type: "number", description: "Articles per source (default: 15, max: 50)", default: 15 },
      },
      required: ["sources"],
    },
  },
  {
    name: "search_news",
    description: "Search cached news articles by keyword, source, sentiment",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search keywords" },
        source: { type: "string", description: "Filter by source" },
        sentiment: { type: "string", enum: ["positive", "neutral", "negative"], description: "Filter by sentiment" },
        limit: { type: "number", description: "Max results (default: 50)", default: 50 },
      },
      required: ["query"],
    },
  },
  {
    name: "get_trending",
    description: "Get trending articles sorted by engagement",
    inputSchema: {
      type: "object",
      properties: {
        limit: { type: "number", description: "Number of articles (default: 25, max: 100)", default: 25 },
        hours: { type: "number", description: "Last N hours (default: 24)", default: 24 },
      },
      required: [],
    },
  },
  {
    name: "filter_by_category",
    description: "Filter cached articles by category",
    inputSchema: {
      type: "object",
      properties: {
        categories: { type: "array", items: { type: "string" }, description: "Categories to filter by" },
        limit: { type: "number", description: "Max results (default: 50)", default: 50 },
      },
      required: ["categories"],
    },
  },
  {
    name: "analyze_sentiment",
    description: "Analyze sentiment of cached articles",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search query" },
        source: { type: "string", description: "Filter by source" },
      },
      required: ["query"],
    },
  },
  {
    name: "get_cache_stats",
    description: "Get cache statistics",
    inputSchema: { type: "object", properties: {}, required: [] },
  },
  {
    name: "scrape_url",
    description: "Fetch and parse any URL — extracts title, headings, paragraphs, links, images, and full text",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "The URL to scrape (must start with http:// or https://)" },
        selector: { type: "string", description: "Optional CSS selector to scope scraping to specific elements" },
        max_length: { type: "number", description: "Maximum characters to return (default: 10000, max: 100000)", default: 10000 },
        extract_links: { type: "boolean", description: "Whether to extract all links from the page (default: false)", default: false },
      },
      required: ["url"],
    },
  },
];

// ─── CORS headers ───────────────────────────────────────────────────────

const CORS = {
  headers: {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
  },
};

// ─── Tool execution ─────────────────────────────────────────────────────

async function executeTool(
  name: string,
  args: Record<string, unknown>,
  env: Env
): Promise<ToolCallResponse> {
  try {
    const userAgent = env.USER_AGENT || "NewsScraperCF/1.0";

    switch (name) {
      case "scrape_hackernews": {
        const limit = (args.limit as number) || 30;
        const category = (args.category as string) || null;
        const minScore = (args.min_score as number) || 0;
        const articles = await scrapeHackerNews(limit * 2, userAgent);
        let results = articles.filter((a: any) => a.score >= minScore);
        if (category) results = results.filter((a: any) => getCategory(a.title) === category);
        await cacheSet(env, `hackernews_${category || "all"}`, results);
        return { content: [{ type: "text", text: JSON.stringify({ source: "hackernews", count: results.length, articles: results.slice(0, limit) }, null, 2) }] };
      }
      case "scrape_google_news": {
        const query = args.query as string;
        const limit = (args.limit as number) || 20;
        const region = (args.region as string) || "US";
        const articles = await scrapeGoogleNews(query, limit, region, userAgent);
        await cacheSet(env, `google_news_${query}`, articles);
        return { content: [{ type: "text", text: JSON.stringify({ source: "google_news", query, count: articles.length, articles: articles.slice(0, limit) }, null, 2) }] };
      }
      case "scrape_reddit": {
        const subreddits = args.subreddits as string[];
        const limit = (args.limit as number) || 25;
        const sort = (args.sort as string) || "hot";
        const articles = await scrapeReddit(subreddits, limit, sort, userAgent);
        await cacheSet(env, `reddit_${subreddits.join("_")}`, articles);
        return { content: [{ type: "text", text: JSON.stringify({ source: "reddit", subreddits, count: articles.length, articles: articles.slice(0, limit * subreddits.length) }, null, 2) }] };
      }
      case "scrape_tech_blogs": {
        const sources = args.sources as string[];
        const limit = (args.limit as number) || 15;
        const articles = await scrapeTechBlogs(sources, limit, userAgent);
        await cacheSet(env, `tech_blogs_${sources.join("_")}`, articles);
        return { content: [{ type: "text", text: JSON.stringify({ source: "tech_blogs", sources, count: articles.length, articles: articles.slice(0, limit * sources.length) }, null, 2) }] };
      }
      case "search_news": {
        const query = args.query as string;
        const source = (args.source as string) || null;
        const sentiment = (args.sentiment as string) || null;
        const limit = (args.limit as number) || 50;
        const allArticles = await cacheGetAll(env);
        const results = searchArticles(query, allArticles, { source, sentiment, limit });
        return { content: [{ type: "text", text: JSON.stringify({ query, filters: { source, sentiment }, count: results.length, articles: results }, null, 2) }] };
      }
      case "get_trending": {
        const limit = (args.limit as number) || 25;
        const hours = (args.hours as number) || 24;
        const allArticles = await cacheGetAll(env);
        const trending = getTrending(allArticles, limit, hours);
        return { content: [{ type: "text", text: JSON.stringify({ timeframe: `last_${hours}_hours`, count: trending.length, articles: trending }, null, 2) }] };
      }
      case "filter_by_category": {
        const categories = args.categories as string[];
        const limit = (args.limit as number) || 50;
        const allArticles = await cacheGetAll(env);
        const filtered = allArticles.filter((article) => categories.some((cat) => getCategories((article.title as string) || "").includes(cat)));
        return { content: [{ type: "text", text: JSON.stringify({ categories, count: filtered.length, articles: filtered.slice(0, limit) }, null, 2) }] };
      }
      case "analyze_sentiment": {
        const query = args.query as string;
        const source = (args.source as string) || null;
        const allArticles = await cacheGetAll(env);
        const articles = searchArticles(query, allArticles, { source });
        const analysis = analyzeBatch(articles as Array<Record<string, unknown>>);
        return { content: [{ type: "text", text: JSON.stringify({ query, source, total_articles: articles.length, sentiment_analysis: analysis }, null, 2) }] };
      }
      case "get_cache_stats": {
        const stats = await cacheGetStats(env);
        return { content: [{ type: "text", text: JSON.stringify(stats, null, 2) }] };
      }
      case "scrape_url": {
        const url = args.url as string;
        if (!url) return { content: [{ type: "text", text: "Missing required parameter: url" }], isError: true };
        const selector = (args.selector as string) || null;
        const maxLength = Math.min((args.max_length as number) || 10000, 100000);
        const extractLinks = (args.extract_links as boolean) || false;

        const result = await scrapeUrl(url, userAgent, { selector, max_length: maxLength, extract_links: extractLinks });
        return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
      }
      default:
        return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
    }
  } catch (error) {
    return { content: [{ type: "text", text: `Error: ${error instanceof Error ? error.message : String(error)}` }], isError: true };
  }
}

// ─── MCP SSE transport (for RikkaHub, etc.) ─────────────────────────────
// SSE: Client connects to GET /mcp, receives events, sends messages via POST /mcp?sessionId=xxx

const sessions = new Map<string, ReadableStreamDefaultController>();

function generateSessionId(): string {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function handleSseConnection(request: Request, env: Env): Response {
  const sessionId = generateSessionId();
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const headers = new Headers({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Accept",
  });

  // Send the endpoint event so the client knows where to post messages
  writer.write(encoder.encode(`event: endpoint\ndata: ${request.url}?sessionId=${sessionId}\n\n`));
  writer.write(encoder.encode(`event: initialized\ndata: {}\n\n`));

  // Store for handling incoming messages
  // We'll use a simpler approach: store the writer keyed by sessionId
  const messageQueue: string[] = [];
  const resolverMap = new Map<string, (result: string) => void>();

  // Store the session
  // @ts-ignore - Workers runtime
  sessions.set(sessionId, { writer, resolverMap, messageQueue, env });

  // Keep-alive ping
  const keepAlive = setInterval(() => {
    try {
      writer.write(encoder.encode(": keepalive\n\n"));
    } catch {
      clearInterval(keepAlive);
    }
  }, 15000);

  // Cleanup on close
  request.signal?.addEventListener("abort", () => {
    clearInterval(keepAlive);
    sessions.delete(sessionId);
  });

  return new Response(readable, { headers, status: 200 });
}

// ─── HTTP request handler ───────────────────────────────────────────────

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // CORS preflight
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, ...CORS });
    }

    try {
      // ── SSE connection: GET /mcp ──
      if (path === "/mcp" && method === "GET") {
        return handleSseConnection(request, env);
      }

      // ── MCP messages: POST /mcp ──
      if (path === "/mcp" && method === "POST") {
        // Check if this is an SSE message (has sessionId query param)
        const sessionId = url.searchParams.get("sessionId");

        if (sessionId && sessions.has(sessionId)) {
          // SSE transport mode: client posted a message for the session
          const body = (await request.json()) as Record<string, unknown>;
          const session = sessions.get(sessionId)!;
          const result = await handleJsonRpc(body, env);
          const encoder = new TextEncoder();
          const writer = session.writer;
          writer.write(encoder.encode(`data: ${JSON.stringify(result)}\n\n`));
          return jsonResponse({ ok: true }, 200);
        } else if (sessionId) {
          return jsonResponse({ error: "Session not found" }, 404);
        } else {
          // Streamable HTTP: direct JSON-RPC POST
          const body = (await request.json()) as Record<string, unknown>;
          const result = await handleJsonRpc(body, env);
          return jsonResponse(result, 200, { "X-MCP-Protocol": "streamable-http" });
        }
      }

      // ── REST API: GET / ──
      if (path === "/" && method === "GET") {
        return jsonResponse({
          name: "news-scraper-cf-workers",
          version: "1.0.0",
          description: "Cloudflare Workers API for scraping HackerNews, Google News, Reddit, and tech blogs",
          endpoints: {
            "GET /": "API info",
            "GET /tools": "List tools",
            "POST /tools": "Call tool (body: { name, arguments })",
            "POST /tools/:toolName": "Call specific tool",
            "GET /mcp": "MCP SSE transport (for RikkaHub, etc.)",
            "POST /mcp": "MCP Streamable HTTP + SSE messages",
          },
        }, 200);
      }

      // ── REST API: GET /tools ──
      if (path === "/tools" && method === "GET") {
        return jsonResponse({ tools: TOOLS }, 200);
      }

      // ── REST API: POST /tools ──
      if (path === "/tools" && method === "POST") {
        const body = (await request.json()) as { name?: string; arguments?: Record<string, unknown> };
        if (!body.name) return jsonResponse({ error: "Missing 'name' field" }, 400);
        const result = await executeTool(body.name, body.arguments || {}, env);
        return jsonResponse(result, 200);
      }

      // ── REST API: POST /tools/:toolName ──
      if (path.startsWith("/tools/") && method === "POST") {
        const toolName = path.split("/tools/")[1];
        const body = (await request.json()) as Record<string, unknown>;
        const result = await executeTool(toolName, body || {}, env);
        return jsonResponse(result, 200);
      }

      // 404
      return jsonResponse({ error: "Not found" }, 404);
    } catch (error) {
      return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 500);
    }
  },
};

// ─── JSON-RPC handler ──────────────────────────────────────────────────

async function handleJsonRpc(body: Record<string, unknown>, env: Env): Promise<Record<string, unknown>> {
  const { id, method, params } = body as { id?: unknown; method?: string; params?: Record<string, unknown> };

  if (method === "initialize") {
    return { jsonrpc: "2.0", id, result: { protocolVersion: "2025-03-26", capabilities: { tools: {} }, serverInfo: { name: "news-scraper", version: "1.0.0" } } };
  }

  if (method === "notifications/initialized") {
    return {}; // No response needed
  }

  if (method === "tools/list") {
    return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  }

  if (method === "tools/call") {
    const toolName = params?.name as string;
    const toolArgs = (params?.arguments as Record<string, unknown>) || {};
    if (!toolName) return { jsonrpc: "2.0", id, error: { code: -32602, message: "Missing tool name" } };
    const result = await executeTool(toolName, toolArgs, env);
    return { jsonrpc: "2.0", id, result: { content: result.content, isError: result.isError ?? false } };
  }

  if (method === "ping") {
    return { jsonrpc: "2.0", id, result: {} };
  }

  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

// ─── Helpers ────────────────────────────────────────────────────────────

function jsonResponse(data: unknown, status: number = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "Content-Type": "application/json", ...CORS.headers, ...extraHeaders },
  });
}