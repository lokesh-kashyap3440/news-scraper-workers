import { parseStringPromise } from "xml2js";
import type { TechBlogArticle } from "../types";

const FEED_URLS: Record<string, string> = {
  techcrunch: "https://techcrunch.com/feed/",
  arxiv: "http://export.arxiv.org/rss/cs.AI",
  medium: "https://medium.com/feed/tag/technology",
  devto: "https://dev.to/api/articles?per_page=50&tag=technology",
};

export async function scrapeTechBlogs(
  sources: string[],
  limit: number = 15,
  userAgent: string
): Promise<TechBlogArticle[]> {
  const articles: TechBlogArticle[] = [];

  for (const source of sources) {
    const sourceArticles = await scrapeSource(source, limit, userAgent);
    articles.push(...sourceArticles);
  }

  return articles;
}

async function scrapeSource(
  source: string,
  limit: number,
  userAgent: string
): Promise<TechBlogArticle[]> {
  try {
    switch (source.toLowerCase()) {
      case "techcrunch":
        return await scrapeTechCrunch(limit, userAgent);
      case "arxiv":
        return await scrapeArxiv(limit, userAgent);
      case "medium":
        return await scrapeMedium(limit, userAgent);
      case "devto":
        return await scrapeDevTo(limit, userAgent);
      default:
        return [];
    }
  } catch (error) {
    console.error(`Error scraping ${source}:`, error);
    return [];
  }
}

async function scrapeTechCrunch(
  limit: number,
  userAgent: string
): Promise<TechBlogArticle[]> {
  try {
    const response = await fetch(FEED_URLS.techcrunch, {
      headers: { "User-Agent": userAgent },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const xml = await response.text();
    const parsedData = await parseStringPromise(xml);
    const articles: TechBlogArticle[] = [];

    if (parsedData.rss && parsedData.rss.channel) {
      const items = parsedData.rss.channel[0]?.item || [];

      for (let i = 0; i < Math.min(items.length, limit); i++) {
        try {
          const item = items[i];
          const title = (
            (item.title as Array<unknown>)?.[0] || ""
          ).toString();
          const link = (
            (item.link as Array<unknown>)?.[0] || ""
          ).toString();
          const pubDate = (
            (item.pubDate as Array<unknown>)?.[0] || ""
          ).toString();
          const description = (
            (item.description as Array<unknown>)?.[0] || ""
          ).toString();

          if (title && link) {
            articles.push({
              title: stripHTML(title),
              url: link,
              source: "techcrunch",
              date: pubDate,
              description: stripHTML(description).substring(0, 200),
              timestamp: new Date(pubDate).getTime() || Date.now(),
            });
          }
        } catch (error) {
          console.error("Error parsing TechCrunch article:", error);
        }
      }
    }

    return articles;
  } catch (error) {
    console.error("Error scraping TechCrunch:", error);
    return [];
  }
}

async function scrapeArxiv(
  limit: number,
  userAgent: string
): Promise<TechBlogArticle[]> {
  try {
    const response = await fetch(FEED_URLS.arxiv, {
      headers: { "User-Agent": userAgent },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const xml = await response.text();
    const parsedData = await parseStringPromise(xml);
    const articles: TechBlogArticle[] = [];

    if (parsedData.feed && parsedData.feed.entry) {
      const entries = Array.isArray(parsedData.feed.entry)
        ? parsedData.feed.entry
        : [parsedData.feed.entry];

      for (let i = 0; i < Math.min(entries.length, limit); i++) {
        try {
          const entry = entries[i];
          const title = (
            (entry.title as Array<unknown>)?.[0] || ""
          ).toString();
          const link = (
            (entry.link as Array<{ $: Record<string, string> }>)?.[0]?.$
              ?.href || ""
          ).toString();
          const published = (
            (entry.published as Array<unknown>)?.[0] || ""
          ).toString();
          const author = (
            (entry.author as Array<{ name: Array<unknown> }>)?.[0]?.name?.[0] || "Unknown"
          ).toString();
          const summary = (
            (entry.summary as Array<unknown>)?.[0] || ""
          ).toString();

          if (title && link) {
            articles.push({
              title: title.trim(),
              url: link,
              source: "arxiv",
              date: published,
              author,
              description: summary.substring(0, 200),
              timestamp: new Date(published).getTime() || Date.now(),
            });
          }
        } catch (error) {
          console.error("Error parsing ArXiv article:", error);
        }
      }
    }

    return articles;
  } catch (error) {
    console.error("Error scraping ArXiv:", error);
    return [];
  }
}

async function scrapeMedium(
  limit: number,
  userAgent: string
): Promise<TechBlogArticle[]> {
  try {
    const response = await fetch(FEED_URLS.medium, {
      headers: { "User-Agent": userAgent },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const xml = await response.text();
    const parsedData = await parseStringPromise(xml);
    const articles: TechBlogArticle[] = [];

    if (parsedData.rss && parsedData.rss.channel) {
      const items = parsedData.rss.channel[0]?.item || [];

      for (let i = 0; i < Math.min(items.length, limit); i++) {
        try {
          const item = items[i];
          const title = (
            (item.title as Array<unknown>)?.[0] || ""
          ).toString();
          const link = (
            (item.link as Array<unknown>)?.[0] || ""
          ).toString();
          const pubDate = (
            (item.pubDate as Array<unknown>)?.[0] || ""
          ).toString();
          const creator = (
            (item["dc:creator"] as Array<unknown>)?.[0] || "Unknown"
          ).toString();
          const description = (
            (item.description as Array<unknown>)?.[0] || ""
          ).toString();

          if (title && link) {
            articles.push({
              title: title.trim(),
              url: link,
              source: "medium",
              date: pubDate,
              author: creator,
              description: stripHTML(description).substring(0, 200),
              timestamp: new Date(pubDate).getTime() || Date.now(),
            });
          }
        } catch (error) {
          console.error("Error parsing Medium article:", error);
        }
      }
    }

    return articles;
  } catch (error) {
    console.error("Error scraping Medium:", error);
    return [];
  }
}

async function scrapeDevTo(
  limit: number,
  userAgent: string
): Promise<TechBlogArticle[]> {
  try {
    const response = await fetch(FEED_URLS.devto, {
      headers: { "User-Agent": userAgent },
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const items = (await response.json()) as Array<Record<string, unknown>>;
    const articles: TechBlogArticle[] = [];

    for (let i = 0; i < Math.min(items.length, limit); i++) {
      try {
        const item = items[i];
        const title = (item.title as string) || "";
        const url = (item.url as string) || "";
        const publishedAt = (item.published_at as string) || "";
        const user = item.user as Record<string, unknown> | undefined;
        const author = (user?.name as string) || "Unknown";
        const description = (item.description as string) || "";

        if (title && url) {
          articles.push({
            title,
            url,
            source: "devto",
            date: publishedAt,
            author,
            description: description.substring(0, 200),
            timestamp: new Date(publishedAt).getTime() || Date.now(),
          });
        }
      } catch (error) {
        console.error("Error parsing Dev.to article:", error);
      }
    }

    return articles;
  } catch (error) {
    console.error("Error scraping Dev.to:", error);
    return [];
  }
}

function stripHTML(text: string): string {
  return text
    .replace(/<[^>]*>/g, "")
    .replace(/&[a-z]+;/gi, " ")
    .trim();
}