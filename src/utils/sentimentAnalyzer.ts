// Simple sentiment analyzer for Cloudflare Workers
// Replaces the 'sentiment' npm package with a lightweight implementation

// Positive and negative word lists (subset of the AFINN lexicon)
const POSITIVE_WORDS = new Set([
  "good", "great", "excellent", "amazing", "awesome", "best", "love",
  "happy", "wonderful", "fantastic", "brilliant", "perfect", "beautiful",
  "outstanding", "superb", "impressive", "remarkable", "exceptional",
  "incredible", "magnificent", "success", "successful", "win", "winner",
  "positive", "better", "improve", "improved", "improvement", "growth",
  "profit", "benefit", "advantage", "breakthrough", "innovative",
  "exciting", "fast", "efficient", "powerful", "smart", "easy",
  "free", "new", "launch", "release", "update", "feature",
]);

const NEGATIVE_WORDS = new Set([
  "bad", "terrible", "horrible", "worst", "hate", "ugly", "poor",
  "sad", "awful", "dreadful", "disappointing", "failure", "fail",
  "negative", "worse", "decline", "declined", "loss", "lost",
  "problem", "issue", "bug", "error", "crash", "broken", "risk",
  "threat", "danger", "vulnerability", "attack", "hack", "breach",
  "malware", "virus", "slow", "difficult", "hard", "complicated",
  "expensive", "cost", "waste", "cancel", "quit", "fire", "layoff",
]);

export interface SentimentResult {
  score: number;
  comparative: number;
}

export function analyzeSentiment(text: string): SentimentResult {
  const words = text
    .toLowerCase()
    .replace(/[^a-z\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  let score = 0;

  for (const word of words) {
    if (POSITIVE_WORDS.has(word)) score += 1;
    if (NEGATIVE_WORDS.has(word)) score -= 1;
  }

  return {
    score,
    comparative: words.length > 0 ? score / words.length : 0,
  };
}

export interface BatchAnalysisResult {
  positive_articles: Array<{ title: string; score: number; url?: string }>;
  neutral_articles: Array<{ title: string; score: number; url?: string }>;
  negative_articles: Array<{ title: string; score: number; url?: string }>;
  average_sentiment: number;
  summary: string;
}

export function analyzeBatch(
  articles: Array<Record<string, unknown>>
): BatchAnalysisResult {
  const positive: Array<{ title: string; score: number; url?: string }> = [];
  const neutral: Array<{ title: string; score: number; url?: string }> = [];
  const negative: Array<{ title: string; score: number; url?: string }> = [];

  let totalScore = 0;

  for (const article of articles) {
    const title = (article.title as string) || "";
    const sentiment = analyzeSentiment(title);
    const item: { title: string; score: number; url?: string } = {
      title,
      score: sentiment.score,
    };

    if (article.url) {
      item.url = article.url as string;
    }

    if (sentiment.score > 0) {
      positive.push(item);
    } else if (sentiment.score < 0) {
      negative.push(item);
    } else {
      neutral.push(item);
    }

    totalScore += sentiment.score;
  }

  const averageSentiment = articles.length ? totalScore / articles.length : 0;
  const summary = generateSummary(positive.length, neutral.length, negative.length);

  return {
    positive_articles: positive,
    neutral_articles: neutral,
    negative_articles: negative,
    average_sentiment: averageSentiment,
    summary,
  };
}

function generateSummary(
  positiveCount: number,
  neutralCount: number,
  negativeCount: number
): string {
  const total = positiveCount + neutralCount + negativeCount;
  if (total === 0) return "No articles to analyze";

  const positivePercent = ((positiveCount / total) * 100).toFixed(1);
  const neutralPercent = ((neutralCount / total) * 100).toFixed(1);
  const negativePercent = ((negativeCount / total) * 100).toFixed(1);

  return `Positive: ${positivePercent}%, Neutral: ${neutralPercent}%, Negative: ${negativePercent}%`;
}