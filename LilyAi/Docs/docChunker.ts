function splitOversizedBlock(block: string, maxChars: number): string[] {
  const parts: string[] = [];
  let cursor = block.trim();
  while (cursor.length > maxChars) {
    const window = cursor.slice(0, maxChars);
    let cut = Math.max(
      window.lastIndexOf('\n'),
      window.lastIndexOf('. '),
      window.lastIndexOf('! '),
      window.lastIndexOf('? '),
    );
    if (cut < Math.floor(maxChars * 0.4)) {
      cut = window.lastIndexOf(' ');
    }
    if (cut <= 0) {
      cut = maxChars;
    } else if (cursor[cut] === '.' || cursor[cut] === '!' || cursor[cut] === '?') {
      cut += 1;
    }
    parts.push(cursor.slice(0, cut).trim());
    cursor = cursor.slice(cut).trim();
  }
  if (cursor) parts.push(cursor);
  return parts;
}

export function splitTextIntoChunks(
  rawText: string,
  maxChars = 4500,
): string[] {
  const normalized = rawText.trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      if (current) {
        chunks.push(current);
        current = '';
      }
      chunks.push(...splitOversizedBlock(para, maxChars));
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length > maxChars && current) {
      chunks.push(current);
      current = para;
    } else {
      current = candidate;
    }
  }

  if (current) chunks.push(current);
  return chunks;
}
