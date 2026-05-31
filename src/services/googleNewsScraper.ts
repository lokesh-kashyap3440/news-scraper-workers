import * as cheerio from "cheerio";
import type { GoogleNewsArticle } from "../types";

const BASE_URL = "https://news.google.com/search";

export async function scrapeGoogleNews(
  query: string,
  limit: number = 20,
  region: string = "US",
  userAgent: string
): Promise<GoogleNewsArticle[]> {
  try {
    const url = `${BASE_URL}?q=${encodeURIComponent(query)}&ceid=${region}:${region}`;

    const response = await fetch(url, {
      headers: {
        "User-Agent": userAgent,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const articles: GoogleNewsArticle[] = [];

    // Google News uses various selectors for articles
    $("article, c-wiz article, div[data-n-topbar-container]").each(
      (_: number, element: cheerio.Element) => {
        if (articles.length >= limit) return false;

        try {
          const $article = $(element);
          const titleElement = $article.find("h3, h4, a[href]").first();
          const title = titleElement.text().trim();

          // Get link
          const linkElement = $article.find("a").first();
          const href = linkElement.attr("href") || "";

          // Parse URL (Google News uses encoded URLs)
          let articleUrl = href;
          if (href.includes("url=")) {
            const urlMatch = href.match(/url=([^&]+)/);
            if (urlMatch) {
              articleUrl = decodeURIComponent(urlMatch[1]);
            }
          } else if (href.startsWith("./")) {
            articleUrl = `https://news.google.com${href.substring(1)}`;
          }

          // Get source
          const metaText = $article.find("div[role='link'], span").last().text();
          const sourceMatch = metaText.match(/^([^•]+)/);
          const source = sourceMatch ? sourceMatch[1].trim() : "Unknown";

          // Extract date
          const dateElement = $article.find("time");
          const date = dateElement.attr("datetime") || dateElement.text() || "Unknown";

          if (title && articleUrl) {
            articles.push({
              title,
              url: articleUrl,
              source: source || "google_news",
              date: date || "Unknown",
              timestamp: Date.now(),
            });
          }
        } catch (error) {
          console.error("Error parsing Google News article:", error);
        }
      }
    );

    // If no articles found with specific selectors, try a broader approach
    if (articles.length === 0) {
      $("a[href]").each((_index: number, element: cheerio.Element) => {
        if (articles.length >= limit) return false;

        const $link = $(element);
        const href = $link.attr("href") || "";
        const text = $link.text().trim();

        // Filter for article-like links
        if (
          text.length > 20 &&
          !href.includes("google.com") &&
          !text.includes("Sign in") &&
          !text.includes("Settings")
        ) {
          let articleUrl = href;
          if (href.includes("url=")) {
            const urlMatch = href.match(/url=([^&]+)/);
            if (urlMatch) {
              articleUrl = decodeURIComponent(urlMatch[1]);
            }
          }

          articles.push({
            title: text,
            url: articleUrl,
            source: "google_news",
            date: "Unknown",
            timestamp: Date.now(),
          });
        }
      });
    }

    return articles;
  } catch (error) {
    console.error("Error scraping Google News:", error);
    return [];
  }
}