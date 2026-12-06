import {
  extractHtmlMetadata,
  extractKeySentences,
  stripHtmlToText,
  tokenizeTopic,
} from './htmlExtractor.ts';
import {runWebSearch} from './searchProviders.ts';
import type {
  ExtractedPageContent,
  FailedResearchSource,
  WebResearchInput,
  WebResearchOutput,
} from './types.ts';
import {assertPublicWebUrl, fetchPublicPage, ToolInputError} from './urlSafety.ts';

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

function collectExplicitUrls(rawUrls: unknown): string[] {
  if (!Array.isArray(rawUrls)) return [];
  const valid: string[] = [];
  const seen = new Set<string>();
  for (const item of rawUrls) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const canonical = assertPublicWebUrl(item).toString();
    if (!seen.has(canonical)) {
      seen.add(canonical);
      valid.push(canonical);
    }
  }
  return valid;
}

async function fetchAndExtractPage(
  targetUrl: string,
  topicKeywords: string[],
  maxFindingsPerPage: number,
): Promise<ExtractedPageContent> {
  const page = await fetchPublicPage(targetUrl, {timeoutMs: 8500, maxBytes: 750_000});
  const parsedUrl = new URL(page.finalUrl);

  let title = parsedUrl.hostname;
  let description = '';
  let headings: string[] = [];
  let plainText = '';

  if (page.contentType.includes('application/json')) {
    plainText = page.body.slice(0, 12_000);
  } else if (page.contentType.includes('text/plain')) {
    plainText = page.body.replace(/\s+/g, ' ').trim();
  } else {
    const meta = extractHtmlMetadata(page.body);
    title = meta.title || parsedUrl.hostname;
    description = meta.description;
    headings = meta.headings;
    plainText = stripHtmlToText(page.body);
  }

  const words = plainText ? plainText.split(/\s+/).filter(Boolean) : [];
  const keySentences = extractKeySentences(
    plainText,
    topicKeywords,
    maxFindingsPerPage,
  );
  const excerpt =
    description ||
    keySentences[0] ||
    plainText.slice(0, 260) ||
    'No readable text extracted.';

  return {
    url: targetUrl,
    finalUrl: page.finalUrl,
    title,
    description,
    headings,
    excerpt,
    keySentences,
    wordCount: words.length,
  };
}

function formatResearchText(
  topic: string,
  summaryPoints: string[],
  sources: ExtractedPageContent[],
  failed: FailedResearchSource[],
): string {
  const lines: string[] = [`Web research brief: "${topic}"`];
  if (summaryPoints.length > 0) {
    lines.push('', 'Key findings:');
    summaryPoints.forEach((pt, i) => lines.push(`${i + 1}. ${pt}`));
  }
  if (sources.length > 0) {
    lines.push('', 'Sources:');
    sources.forEach((src, i) =>
      lines.push(`[${i + 1}] ${src.title} (${src.wordCount} words) — ${src.finalUrl}`),
    );
  }
  if (failed.length > 0) {
    lines.push('', `Unreachable sources: ${failed.length}`);
  }
  return lines.join('\n');
}

export async function runWebResearch(
  input: WebResearchInput,
): Promise<WebResearchOutput> {
  const query = typeof input.query === 'string' ? input.query.trim() : '';
  const explicitUrls = collectExplicitUrls(input.urls);
  if (!query && explicitUrls.length === 0) {
    throw new ToolInputError(
      'Provide a research "query" or at least one valid public URL in "urls".',
      400,
    );
  }

  const maxPages = clampInt(input.maxPages, 3, 1, 5);
  const maxFindingsPerPage = clampInt(input.maxFindingsPerPage, 3, 1, 6);
  const candidateUrls = explicitUrls.slice(0, maxPages);
  const queriesUsed: string[] = [];

  if (candidateUrls.length < maxPages && query) {
    queriesUsed.push(query);
    const search = await runWebSearch({query, maxResults: maxPages * 2});
    for (const hit of search.results) {
      if (candidateUrls.length >= maxPages) break;
      if (!candidateUrls.includes(hit.url)) {
        candidateUrls.push(hit.url);
      }
    }
  }

  const topic = query || candidateUrls[0] || 'web-research';
  const keywords = tokenizeTopic(topic);

  const settled = await Promise.allSettled(
    candidateUrls.map((url) =>
      fetchAndExtractPage(url, keywords, maxFindingsPerPage),
    ),
  );

  const sources: ExtractedPageContent[] = [];
  const failedSources: FailedResearchSource[] = [];

  settled.forEach((outcome, index) => {
    const url = candidateUrls[index];
    if (outcome.status === 'fulfilled') {
      sources.push(outcome.value);
    } else {
      failedSources.push({
        url,
        reason:
          outcome.reason instanceof Error
            ? outcome.reason.message
            : 'Failed to fetch source',
      });
    }
  });

  const summaryPoints: string[] = [];
  const seenPoints = new Set<string>();
  sources.forEach((src, idx) => {
    const tag = `[${idx + 1}]`;
    const candidates =
      src.keySentences.length > 0 ? src.keySentences : [src.excerpt];
    for (const sentence of candidates) {
      const fp = sentence.toLowerCase().slice(0, 60);
      if (!seenPoints.has(fp)) {
        seenPoints.add(fp);
        summaryPoints.push(`${tag} ${sentence}`);
      }
    }
  });

  return {
    topic,
    queriesUsed,
    summaryPoints: summaryPoints.slice(0, maxPages * maxFindingsPerPage),
    sources,
    failedSources,
    formattedText: formatResearchText(topic, summaryPoints, sources, failedSources),
  };
}
