import { getWorkEntityNameSearchThresholds } from '../constants/constants';

/** Expands camelCase boundaries into spaces so pg_trgm can score short typos per word (e.g. SomeNewActivity). */
function workEntityNameSplitLowerSql(nameColumnSql: string): string {
  return `lower(regexp_replace(regexp_replace(${nameColumnSql}::text, '([a-z])([A-Z])', '\\1 \\2', 'g'), '([A-Z])([A-Z][a-z])', '\\1 \\2', 'g'))`;
}

function workEntityNameFuzzyMatchSqlForToken(
  nameColumnSql: string,
  searchExpr: string,
  simThresholdExpr: string,
  wordThresholdExpr: string,
): string {
  const split = workEntityNameSplitLowerSql(nameColumnSql);
  return `(
    similarity(lower(${nameColumnSql}::text), lower(${searchExpr}::text)) > ${simThresholdExpr}
    OR word_similarity(lower(${searchExpr}::text), lower(${nameColumnSql}::text)) > ${wordThresholdExpr}
    OR word_similarity(lower(${searchExpr}::text), ${split}) > ${wordThresholdExpr}
  )`;
}

export function splitWorkEntitySearchTokens(search: string): string[] {
  return search.trim().split(/\s+/).filter(Boolean);
}

export type TWorkEntityNameFuzzyWhere = {
  sql: string;
  replacements: Record<string, string | number>;
};

/** Builds parameterized fuzzy name WHERE clause; multi-token queries AND per-token fuzzy matches. */
export function buildWorkEntityNameFuzzyWhere(
  nameColumnSql: string,
  search: string,
): TWorkEntityNameFuzzyWhere | null {
  const tokens = splitWorkEntitySearchTokens(search);
  if (!tokens.length) return null;

  const parts: string[] = [];
  const replacements: Record<string, string | number> = {};

  tokens.forEach((token, i) => {
    const useIndexedKeys = tokens.length > 1;
    const searchKey = useIndexedKeys ? `search${i}` : 'search';
    const simKey = useIndexedKeys ? `simThreshold${i}` : 'simThreshold';
    const wordKey = useIndexedKeys ? `wordThreshold${i}` : 'wordThreshold';
    const th = getWorkEntityNameSearchThresholds(token);

    replacements[searchKey] = token;
    replacements[simKey] = th.similarity;
    replacements[wordKey] = th.wordSimilarity;

    parts.push(
      workEntityNameFuzzyMatchSqlForToken(
        nameColumnSql,
        `:${searchKey}`,
        `:${simKey}`,
        `:${wordKey}`,
      ),
    );
  });

  const sql =
    parts.length === 1 ? parts[0] : parts.map((p) => `(${p})`).join(' AND ');

  return { sql, replacements };
}

/** Builds a literal fuzzy name WHERE clause for Sequelize `literal()` (e.g. findByTypeMinimal). */
export function buildWorkEntityNameFuzzyLiteral(
  nameColumnSql: string,
  search: string,
  escape: (value: string) => string,
): string | null {
  const tokens = splitWorkEntitySearchTokens(search);
  if (!tokens.length) return null;

  const parts = tokens.map((token) => {
    const esc = escape(token);
    const { similarity, wordSimilarity } =
      getWorkEntityNameSearchThresholds(token);
    return workEntityNameFuzzyMatchSqlForToken(
      nameColumnSql,
      esc,
      String(similarity),
      String(wordSimilarity),
    );
  });

  return parts.length === 1
    ? parts[0]
    : parts.map((p) => `(${p})`).join(' AND ');
}
