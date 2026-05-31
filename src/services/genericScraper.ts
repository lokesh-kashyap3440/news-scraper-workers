import * as cheerio from "cheerio";

export interface ScrapedResult {
  url: string;
  title: string;
  description: string;
  headings: { level: number; text: string }[];
  paragraphs: string[];
  links: { text: string; href: string }[];
  images: { alt: string; src: string }[];
  content_text: string;
  raw_text: string;
}

export async function scrapeUrl(
  url: string,
  userAgent: string,
  options?: {
    selector?: string | null;
    max_length?: number;
    extract_links?: boolean;
  }
): Promise<ScrapedResult> {
  const maxLength = options?.max_length || 10000;
  const selector = options?.selector || null;
  const extractLinks = options?.extract_links || false;

  // Validate URL
  if (!url.startsWith("http://") && !url.startsWith("https://")) {
    throw new Error("Invalid URL: must start with http:// or https://");
  }

  const response = await fetch(url, {
    headers: {
      "User-Agent": userAgent,
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${response.statusText}`);
  }

  const contentType = response.headers.get("content-type") || "";

  // Handle non-HTML responses
  if (!contentType.includes("text/html") && !contentType.includes("application/xhtml")) {
    const text = await response.text();
    return {
      url,
      title: "",
      description: "",
      headings: [],
      paragraphs: [],
      links: [],
      images: [],
      content_text: text.slice(0, maxLength),
      raw_text: text.slice(0, maxLength),
    };
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  // If a CSS selector is provided, scope everything to matching elements
  const $root = selector ? $(selector) : $("body");

  // Title
  const title =
    $root.find("title").first().text().trim() ||
    $("title").first().text().trim() ||
    $root.find("h1").first().text().trim() ||
    "";

  // Meta description
  const description =
    $root.find('meta[name="description"]').attr("content") ||
    $('meta[name="description"]').attr("content") ||
    $root.find('meta[property="og:description"]').attr("content") ||
    $('meta[property="og:description"]').attr("content") ||
    "";

  // Headings
  const headings: { level: number; text: string }[] = [];
  for (let level = 1; level <= 6; level++) {
    $root.find(`h${level}`).each((_: number, el: cheerio.Element) => {
      const text = $(el).text().trim();
      if (text) headings.push({ level, text: text.slice(0, 500) });
    });
  }

  // Paragraphs
  const paragraphs: string[] = [];
  $root.find("p").each((_: number, el: cheerio.Element) => {
    const text = $(el).text().trim();
    if (text) paragraphs.push(text.slice(0, 2000));
  });

  // Links (only if requested)
  const links: { text: string; href: string }[] = [];
  if (extractLinks) {
    $root.find("a[href]").each((_: number, el: cheerio.Element) => {
      const text = $(el).text().trim().slice(0, 200);
      const href = $(el).attr("href") || "";
      if (text && href && !href.startsWith("#") && !href.startsWith("javascript:")) {
        // Resolve relative URLs
        try {
          const resolved = new URL(href, url).href;
          links.push({ text, href: resolved });
        } catch {
          links.push({ text, href });
        }
      }
    });
  }

  // Images
  const images: { alt: string; src: string }[] = [];
  $root.find("img[src]").each((_: number, el: cheerio.Element) => {
    const alt = $(el).attr("alt") || "";
    const src = $(el).attr("src") || "";
    if (src) {
      try {
        const resolved = new URL(src, url).href;
        images.push({ alt: alt.slice(0, 200), src: resolved });
      } catch {
        images.push({ alt: alt.slice(0, 200), src });
      }
    }
  });

  // Content text — all text from the root element, cleaned up
  const contentText = $root
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

  // Raw text — entire body text
  const rawText = $("body")
    .text()
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);

  return {
    url,
    title: title.slice(0, 500),
    description: description.slice(0, 1000),
    headings: headings.slice(0, 50),
    paragraphs: paragraphs.slice(0, 100),
    links: links.slice(0, 200),
    images: images.slice(0, 50),
    content_text: contentText,
    raw_text: rawText,
  };
}