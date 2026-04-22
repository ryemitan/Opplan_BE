export const WORK_ENTITY_NAME_SEARCH_SIMILARITY_THRESHOLD = 0.3;
export const WORK_ENTITY_NAME_SEARCH_WORD_SIMILARITY_THRESHOLD = 0.3;

/** Short queries produce weaker pg_trgm scores; relax thresholds only for these. */
export const WORK_ENTITY_NAME_SEARCH_SHORT_QUERY_MAX_LEN = 4;

export const WORK_ENTITY_NAME_SEARCH_SIMILARITY_THRESHOLD_SHORT = 0.22;
export const WORK_ENTITY_NAME_SEARCH_WORD_SIMILARITY_THRESHOLD_SHORT = 0.22;

export function getWorkEntityNameSearchThresholds(searchTrimmed: string): {
  similarity: number;
  wordSimilarity: number;
} {
  if (searchTrimmed.length <= WORK_ENTITY_NAME_SEARCH_SHORT_QUERY_MAX_LEN) {
    return {
      similarity: WORK_ENTITY_NAME_SEARCH_SIMILARITY_THRESHOLD_SHORT,
      wordSimilarity: WORK_ENTITY_NAME_SEARCH_WORD_SIMILARITY_THRESHOLD_SHORT,
    };
  }
  return {
    similarity: WORK_ENTITY_NAME_SEARCH_SIMILARITY_THRESHOLD,
    wordSimilarity: WORK_ENTITY_NAME_SEARCH_WORD_SIMILARITY_THRESHOLD,
  };
}
