import { parseStringPromise } from "xml2js";
import type { RedditPost } from "../types";

const RSS_URL = "https://www.reddit.com/r";

export async function scrapeReddit(
  subreddits: string[],
  limit: number = 25,
  sort: string = "hot",
  userAgent: string
): Promise<RedditPost[]> {
  const posts: RedditPost[] = [];

  for (const subreddit of subreddits) {
    const subredditPosts = await scrapeSubreddit(subreddit, limit, userAgent);
    posts.push(...subredditPosts);
  }

  return posts;
}

async function scrapeSubreddit(
  subreddit: string,
  limit: number,
  userAgent: string
): Promise<RedditPost[]> {
  try {
    const rssUrl = `${RSS_URL}/${subreddit}.rss`;
    const response = await fetch(rssUrl, {
      headers: {
        "User-Agent": userAgent,
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xml = await response.text();
    const parsedData = await parseStringPromise(xml);
    const posts: RedditPost[] = [];

    if (parsedData.rss && parsedData.rss.channel && parsedData.rss.channel[0]) {
      const items = parsedData.rss.channel[0].item || [];

      for (let i = 0; i < Math.min(items.length, limit); i++) {
        try {
          const item = items[i];
          const title = (
            (item.title as Array<unknown>)?.[0] || ""
          ).toString();
          const link = (
            (item.link as Array<unknown>)?.[0] || ""
          ).toString();

          // Extract score from description if available
          const description = (
            (item.description as Array<unknown>)?.[0] || ""
          ).toString();
          const scoreMatch = description.match(/Score: (\d+)/);
          const score = scoreMatch ? parseInt(scoreMatch[1], 10) : 0;

          if (title && link) {
            posts.push({
              title,
              url: link,
              subreddit,
              score,
              comments: 0, // RSS doesn't provide comment count
              timestamp: Date.now(),
            });
          }
        } catch (error) {
          console.error("Error parsing Reddit RSS item:", error);
        }
      }
    }

    return posts;
  } catch (error) {
    console.error(`Error scraping Reddit RSS for ${subreddit}:`, error);
    return [];
  }
}