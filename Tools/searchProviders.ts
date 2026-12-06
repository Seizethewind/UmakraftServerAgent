import {decodeHtmlEntities, stripHtmlTags} from './htmlExtractor.ts';
import type {
  WebSearchInput,
  WebSearchOutput,
  WebSearchProviderName,
  WebSearchResultItem,
} from './types.ts';
import {assertPublicWebUrl, fetchPublicPage, ToolInputError} from './urlSafety.ts';

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function unwrapDuckDuckGoUrl(rawHref: string): URL | null {
  const decodedHref = decodeHtmlEntities(rawHref).trim();
  const normalized = decodedHref.startsWith('//')
    ? `https:${decodedHref}`
    : decodedHref.startsWith('/')
      ? `https://duckduckgo.com${decodedHref}`
      : decodedHref;

  try {
    const parsed = new URL(normalized);
    if (parsed.hostname.includes('duckduckgo.com')) {
      const target = parsed.searchParams.get('uddg');
      if (!target) return null;
      return assertPublicWebUrl(target);
    }
    return assertPublicWebUrl(parsed.toString());
  } catch {
    return null;
  }
}

function parseDuckDuckGoHtml(html: string, maxResults: number): WebSearchResultItem[] {
  const results: WebSearchResultItem[] = [];
  const seen = new Set<string>();
  const blocks = html.split(/class="[^"]*result__body[^"]*"/i).slice(1);

  for (const block of blocks) {
    if (results.length >= maxResults) break;
    const linkMatch =
      /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/i.exec(
        block,
      );
    if (!linkMatch) continue;

    const targetUrl = unwrapDuckDuckGoUrl(linkMatch[1]);
    if (!targetUrl || seen.has(targetUrl.toString())) continue;
    seen.add(targetUrl.toString());

    const snippetMatch =
      /<(?:a|div|span)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div|span)>/i.exec(
        block,
      );
    results.push({
      title: stripHtmlTags(linkMatch[2]) || targetUrl.hostname,
      url: targetUrl.toString(),
      snippet: snippetMatch ? stripHtmlTags(snippetMatch[1]) : '',
      domain: targetUrl.hostname,
      source: 'duckduckgo',
    });
  }
  return results;
}

async function searchDuckDuckGoInstant(
  query: string,
  maxResults: number,
): Promise<WebSearchResultItem[]> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const res = await fetchPublicPage(url, {maxBytes: 256_000});
  const data = JSON.parse(res.body) as {
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    RelatedTopics?: Array<{Text?: string; FirstURL?: string}>;
  };
  const items: WebSearchResultItem[] = [];

  if (data.AbstractURL && data.AbstractText) {
    const parsed = assertPublicWebUrl(data.AbstractURL);
    items.push({
      title: data.Heading || parsed.hostname,
      url: parsed.toString(),
      snippet: data.AbstractText,
      domain: parsed.hostname,
      source: 'duckduckgo',
    });
  }

  for (const topic of data.RelatedTopics ?? []) {
    if (items.length >= maxResults) break;
    if (!topic.FirstURL || !topic.Text) continue;
    try {
      const parsed = assertPublicWebUrl(topic.FirstURL);
      items.push({
        title: topic.Text.split(' - ')[0]?.slice(0, 90) || parsed.hostname,
        url: parsed.toString(),
        snippet: topic.Text,
        domain: parsed.hostname,
        source: 'duckduckgo',
      });
    } catch {
      // Skip invalid URLs
    }
  }
  return items;
}

async function searchWikipedia(
  query: string,
  maxResults: number,
): Promise<WebSearchResultItem[]> {
  const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=${maxResults}&utf8=1`;
  const res = await fetchPublicPage(url, {
    maxBytes: 256_000,
    headers: {Accept: 'application/json'},
  });
  const parsed = JSON.parse(res.body) as {
    query?: {search?: Array<{title?: string; snippet?: string}>};
  };
  const hits = parsed.query?.search ?? [];

  return hits
    .filter((h) => typeof h.title === 'string' && h.title.trim())
    .slice(0, maxResults)
    .map((h) => {
      const title = h.title!.trim();
      const pageUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s+/g, '_'))}`;
      return {
        title,
        url: pageUrl,
        snippet: stripHtmlTags(h.snippet ?? ''),
        domain: 'en.wikipedia.org',
        source: 'wikipedia' as const,
      };
    });
}

function formatSearchText(
  query: string,
  provider: WebSearchProviderName,
  results: WebSearchResultItem[],
): string {
  if (results.length === 0) {
    return `No web results found for "${query}".`;
  }
  const lines = results.map((r, idx) => {
    const snippetLine = r.snippet ? `\n   ${r.snippet}` : '';
    return `${idx + 1}. ${r.title} (${r.domain})${snippetLine}\n   ${r.url}`;
  });
  return `Web search for "${query}" via ${provider} (${results.length} results):\n${lines.join('\n')}`;
}

export async function runWebSearch(input: WebSearchInput): Promise<WebSearchOutput> {
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  if (!query || query.length > 400) {
    throw new ToolInputError('Search "query" must be 1-400 characters.', 400);
  }
  const maxResults = clampInt(input.maxResults, 5, 1, 10);

  let providerUsed: WebSearchProviderName = 'duckduckgo';
  let results: WebSearchResultItem[] = [];

  try {
    const htmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const htmlRes = await fetchPublicPage(htmlUrl, {maxBytes: 512_000});
    results = parseDuckDuckGoHtml(htmlRes.body, maxResults);
  } catch {
    results = [];
  }

  if (results.length === 0) {
    try {
      results = await searchDuckDuckGoInstant(query, maxResults);
    } catch {
      results = [];
    }
  }

  if (results.length === 0) {
    providerUsed = 'wikipedia';
    results = await searchWikipedia(query, maxResults);
  }

  return {
    query,
    providerUsed,
    totalResults: results.length,
    results,
    formattedText: formatSearchText(query, providerUsed, results),
  };
}
