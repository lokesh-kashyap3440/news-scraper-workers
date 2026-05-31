import type { Article } from "../types";

export function searchArticles(
  query: string,
  articles: Article[],
  options?: {
    source?: string | null;
    sentiment?: string | null;
    limit?: number;
  }
): Article[] {
  const searchTerm = query.toLowerCase();
  let results = articles.filter((article) =>
    (article.title || "").toLowerCase().includes(searchTerm)
  );

  if (options?.source) {
    results = results.filter((a) => a.source === options?.source);
  }

  if (options?.sentiment) {
    results = results.filter((a) => {
      const sentimentScore = (a.sentiment as number) || 0;
      if (options?.sentiment === "positive") return sentimentScore > 0;
      if (options?.sentiment === "negative") return sentimentScore < 0;
      return sentimentScore === 0;
    });
  }

  return results.slice(0, options?.limit || 50);
}

export function getTrending(
  articles: Article[],
  limit: number = 25,
  hours: number = 24
): Article[] {
  const now = Date.now();
  const timeframe = hours * 60 * 60 * 1000;

  const recentArticles = articles.filter((article) => {
    const articleTime = (article.timestamp as number) || 0;
    return now - articleTime <= timeframe;
  });

  const sorted = recentArticles.sort((a, b) => {
    const scoreA = ((a.score as number) || 0) + ((a.sentiment as number) || 0);
    const scoreB = ((b.score as number) || 0) + ((b.sentiment as number) || 0);
    return scoreB - scoreA;
  });

  return sorted.slice(0, limit);
}

export function deduplicateByUrl(articles: Article[]): Article[] {
  const seen = new Set<string>();
  return articles.filter((article) => {
    const url = (article.url as string) || "";
    if (seen.has(url)) return false;
    seen.add(url);
    return true;
  });
}