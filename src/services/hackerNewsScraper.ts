import * as cheerio from "cheerio";
import type { HackerNewsArticle } from "../types";

const BASE_URL = "https://news.ycombinator.com";

export async function scrapeHackerNews(
  limit: number = 30,
  userAgent: string
): Promise<HackerNewsArticle[]> {
  try {
    const response = await fetch(BASE_URL, {
      headers: {
        "User-Agent": userAgent,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const html = await response.text();
    const $ = cheerio.load(html);
    const articles: HackerNewsArticle[] = [];

    const rows = $("tr.athing");

    rows.each((_: number, element: cheerio.Element) => {
      if (articles.length >= limit) return false;

      try {
        const $row = $(element);
        const titleElement = $row.find("span.titleline > a").first();
        const title = titleElement.text().trim();
        const url = titleElement.attr("href") || "";

        // Get metadata from next row
        const $metaRow = $row.next("tr");
        const scoreText =
          $metaRow.find("span.score").text().match(/(\d+)/) || [];
        const commentsText =
          $metaRow.find("a").last().text().match(/(\d+)/) || [];

        const score = parseInt(scoreText[1] || "0", 10);
        const comments = parseInt(commentsText[1] || "0", 10);
        const time = Date.now();

        if (title && url) {
          articles.push({
            title,
            url: url.startsWith("http") ? url : `https://news.ycombinator.com/${url}`,
            score,
            comments,
            time,
            source: "hackernews",
          });
        }
      } catch (error) {
        console.error("Error parsing HackerNews article:", error);
      }
    });

    return articles;
  } catch (error) {
    console.error("Error scraping HackerNews:", error);
    return [];
  }
}