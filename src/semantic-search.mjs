// Boundary for a future embedder. The current server never requests embeddings.
export function createSemanticSearch({ embed, vectors }) {
  return {
    async search(text, allowedIds, limit) {
      const query = await embed(text);
      const norm = vector => Math.hypot(...vector);
      const denominator = norm(query);
      if (!denominator || !Number.isFinite(denominator)) return [];
      const hits = [];
      for (const id of new Set(allowedIds)) {
        const vector = vectors.get(id);
        if (!vector || vector.length !== query.length) continue;
        const length = norm(vector);
        if (!length || !Number.isFinite(length)) continue;
        const score = query.reduce((sum, value, index) => sum + (value / denominator) * (vector[index] / length), 0);
        if (score > 0) hits.push({ id, score });
      }
      return hits.sort((a, b) => b.score - a.score).slice(0, limit);
    },
  };
}
