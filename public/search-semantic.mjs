// Adapted from crates/ssg-search/src/{artifacts,engine}.rs at
// sebastienrousseau/static-site-generator@56081ea8a11eccdb054e50b8b7b203a8726cf929.
// Copyright © 2023 - 2026 Static Site Generator (SSG).
// SPDX-License-Identifier: MIT

export const dimensions = 64;
export const modelRevision = "ee7c2cb71e6948246b2bf45ef47083d215d69f2a";
export const modelAssets = `search-data/${modelRevision.slice(0, 12)}-d${dimensions}`;
export const quantizationScale = 127;

export function createEncoder(Tokenizer, tokenizerConfig, weights) {
  const tokenizer = new Tokenizer(tokenizerConfig, {});
  const specialIds = new Set(
    tokenizerConfig.added_tokens
      .filter((token) => token.special)
      .map(({ id }) => id),
  );

  return function embed(text, { query = false } = {}) {
    // A Model2Vec embedding is the normalized mean of its token vectors.
    // Summing gives the same unit vector, so averaging is unnecessary.
    const { ids } = tokenizer.encode(text, { add_special_tokens: false });
    const vector = new Float32Array(dimensions);

    // A single Latin-script word split into many fragments is too ambiguous for
    // vector matching. The worker still checks the spelling against the index.
    if (query && /^\p{Script=Latin}{8,}$/u.test(text) && ids.length >= 5)
      return vector;

    for (const id of ids.slice(0, 512)) {
      if (specialIds.has(id) || id * dimensions >= weights.length) continue;
      const offset = id * dimensions;
      for (let column = 0; column < dimensions; column++) {
        vector[column] += weights[offset + column];
      }
    }

    const norm = Math.hypot(...vector);
    if (norm) {
      for (let column = 0; column < dimensions; column++)
        vector[column] /= norm;
    }
    return vector;
  };
}

export function scoreVectors(query, corpus) {
  // As in ssg-search, a dot product of pre-normalized vectors gives cosine similarity.
  const scores = new Float32Array(corpus.length / dimensions);
  for (let row = 0; row < scores.length; row++) {
    const offset = row * dimensions;
    let score = 0;
    for (let column = 0; column < dimensions; column++) {
      score += query[column] * corpus[offset + column];
    }
    scores[row] = Math.max(0, score / quantizationScale);
  }
  return scores;
}
