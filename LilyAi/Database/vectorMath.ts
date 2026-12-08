export const EMBEDDING_DIMENSIONS = 1536;

export function fitEmbeddingDimensions(
  values: unknown,
  targetDim = EMBEDDING_DIMENSIONS,
): number[] | null {
  if (!Array.isArray(values) || values.length === 0) {
    return null;
  }

  const numeric: number[] = [];
  for (let i = 0; i < targetDim; i += 1) {
    const raw = i < values.length ? Number(values[i]) : 0;
    if (!Number.isFinite(raw)) {
      return null;
    }
    numeric.push(raw);
  }

  let normSq = 0;
  for (const val of numeric) {
    normSq += val * val;
  }
  if (normSq === 0) {
    return null;
  }

  const norm = Math.sqrt(normSq);
  return numeric.map((val) => Number((val / norm).toFixed(8)));
}

export function toVectorLiteral(values: number[]): string {
  return `[${values.map((v) => (Number.isFinite(v) ? v : 0)).join(',')}]`;
}
