const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
};

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const n = parseInt(hex, 16);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff
        ? String.fromCodePoint(n)
        : '';
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name.toLowerCase()] ?? full);
}

export function stripHtmlTags(raw: string): string {
  return decodeHtmlEntities(raw.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

export interface HtmlMetadata {
  title: string;
  description: string;
  headings: string[];
}

export function extractHtmlMetadata(html: string): HtmlMetadata {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = titleMatch ? stripHtmlTags(titleMatch[1]) : '';

  const descMatch =
    /<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([\s\S]*?)["'][^>]*>/i.exec(
      html,
    ) ??
    /<meta[^>]+content=["']([\s\S]*?)["'][^>]+(?:name|property)=["'](?:description|og:description)["'][^>]*>/i.exec(
      html,
    );
  const description = descMatch ? stripHtmlTags(descMatch[1]) : '';

  const headings: string[] = [];
  const headingRegex = /<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/gi;
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(html)) !== null && headings.length < 10) {
    const clean = stripHtmlTags(match[1]);
    if (clean.length >= 3 && !headings.includes(clean)) {
      headings.push(clean);
    }
  }

  return {title, description, headings};
}

export function stripHtmlToText(html: string): string {
  const withoutNoise = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/gi, ' ')
    .replace(/<footer\b[^>]*>[\s\S]*?<\/footer>/gi, ' ')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|br)>/gi, '. ');

  return stripHtmlTags(withoutNoise).replace(/\s*\.\s*\.\s*/g, '. ').trim();
}

export function tokenizeTopic(topic: string): string[] {
  return Array.from(
    new Set(
      topic
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length >= 3),
    ),
  );
}

export function extractKeySentences(
  plainText: string,
  topicKeywords: string[],
  maxSentences = 3,
): string[] {
  const candidates = plainText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 45 && s.length <= 360);

  const scored: Array<{sentence: string; score: number; index: number}> = [];
  const seen = new Set<string>();

  candidates.forEach((sentence, index) => {
    const lower = sentence.toLowerCase();
    const fingerprint = lower.slice(0, 64);
    if (seen.has(fingerprint)) return;
    seen.add(fingerprint);

    let keywordHits = 0;
    for (const kw of topicKeywords) {
      if (lower.includes(kw)) keywordHits += 1;
    }

    const positionBonus = index < 12 ? 1.5 : 0;
    const lengthBonus = sentence.length >= 80 && sentence.length <= 240 ? 1 : 0;
    const score = keywordHits * 3 + positionBonus + lengthBonus;
    scored.push({sentence, score, index});
  });

  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return scored.slice(0, maxSentences).map((entry) => entry.sentence);
}
