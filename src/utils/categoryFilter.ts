const CATEGORY_MAP: Record<string, string[]> = {
  ai: [
    "ai", "artificial intelligence", "machine learning", "deep learning",
    "neural network", "llm", "gpt", "transformer", "nlp", "generative",
    "lm", "llama", "claude", "chatgpt",
  ],
  security: [
    "security", "cybersecurity", "hack", "breach", "vulnerability",
    "exploit", "malware", "ransomware", "zero-day", "encryption",
    "password", "phishing", "threat", "attack",
  ],
  crypto: [
    "crypto", "cryptocurrency", "bitcoin", "ethereum", "blockchain",
    "web3", "nft", "defi", "token", "mining", "wallet", "exchange",
    "btc", "eth", "altcoin", "dapp",
  ],
  startups: [
    "startup", "funding", "series a", "series b", "venture capital",
    "vc", "seed round", "ipo", "unicorn", "acquisition", "exit", "founder",
  ],
  cloud: [
    "cloud", "aws", "azure", "gcp", "kubernetes", "docker",
    "serverless", "lambda", "container", "devops", "infrastructure",
    "iaas", "paas", "saas",
  ],
  mobile: [
    "mobile", "ios", "android", "app", "react native", "flutter",
    "smartphone", "iphone", "ipad", "apk", "app store",
  ],
  web: [
    "web", "html", "css", "javascript", "react", "vue", "angular",
    "typescript", "frontend", "backend", "fullstack", "rest api",
    "graphql", "websocket",
  ],
  science: [
    "science", "research", "physics", "biology", "chemistry", "space",
    "quantum", "arxiv", "paper", "experiment", "study",
  ],
  business: [
    "business", "market", "economy", "finance", "stock", "trading",
    "investment", "company", "corporate", "merger", "bankruptcy",
  ],
};

export function getCategory(title: string): string {
  const lowerTitle = title.toLowerCase();

  for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
    for (const keyword of keywords) {
      if (lowerTitle.includes(keyword)) {
        return category;
      }
    }
  }

  return "other";
}

export function getCategories(title: string): string[] {
  const lowerTitle = title.toLowerCase();
  const categories: string[] = [];

  for (const [category, keywords] of Object.entries(CATEGORY_MAP)) {
    for (const keyword of keywords) {
      if (lowerTitle.includes(keyword)) {
        categories.push(category);
        break;
      }
    }
  }

  return categories.length > 0 ? categories : ["other"];
}