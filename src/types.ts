// Shared types for the news scraper Workers API

export interface Env {
  CACHE?: KVNamespace;
  USER_AGENT: string;
  CACHE_TTL: string;
}

export interface Article {
  title: string;
  url: string;
  score?: number;
  comments?: number;
  source: string;
  timestamp?: number;
  sentiment?: number;
  category?: string;
  [key: string]: unknown;
}

export interface HackerNewsArticle extends Article {
  score: number;
  comments: number;
  time: number;
}

export interface GoogleNewsArticle {
  title: string;
  url: string;
  source: string;
  date: string;
  timestamp: number;
}

export interface RedditPost {
  title: string;
  url: string;
  subreddit: string;
  score: number;
  comments: number;
  timestamp: number;
}

export interface TechBlogArticle {
  title: string;
  url: string;
  source: string;
  date: string;
  author?: string;
  description?: string;
  timestamp: number;
}

export interface ToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: string;
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface ToolCallRequest {
  name: string;
  arguments?: Record<string, unknown>;
}

export interface ToolCallResponse {
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}