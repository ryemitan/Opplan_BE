import { SerializedEditorState } from '@modules/operation-plan/interfaces/serialized-editor-state.interface';

const BLOCK_TYPES_WITH_BREAK_AFTER = new Set([
  'paragraph',
  'heading',
  'quote',
  'list',
  'listitem',
  'code',
]);

function collectFromNode(node: unknown, parts: string[]): void {
  if (!node || typeof node !== 'object') {
    return;
  }
  const n = node as Record<string, unknown>;
  const type = n.type;

  if (type === 'text' && typeof n.text === 'string') {
    parts.push(n.text);
    return;
  }
  if (type === 'linebreak') {
    parts.push('\n');
    return;
  }

  if (Array.isArray(n.children)) {
    const isBlock =
      typeof type === 'string' && BLOCK_TYPES_WITH_BREAK_AFTER.has(type);
    for (let i = 0; i < n.children.length; i++) {
      collectFromNode(n.children[i], parts);
    }
    if (isBlock) {
      parts.push('\n');
    }
  }
}

/**
 * Converts Lexical SerializedEditorState JSON to plain text for email snippets.
 */
export function lexicalSerializedStateToPlainText(
  state: SerializedEditorState | Record<string, unknown> | null | undefined,
): string {
  if (!state || typeof state !== 'object') {
    return '';
  }
  const root = (state as Record<string, unknown>).root as
    | Record<string, unknown>
    | undefined;
  if (!root || !Array.isArray(root.children)) {
    return '';
  }
  const parts: string[] = [];
  for (const child of root.children) {
    collectFromNode(child, parts);
  }
  return parts
    .join('')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const SNIPPET_MAX_LINES = 2;
const SNIPPET_MAX_CHARS = 220;

/**
 * Truncates plain text to roughly two lines for email mockups (ellipsis).
 */
export function truncateCommentSnippetPlainText(text: string): string {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return '';
  }
  const lines = normalized.split('\n');
  let excerpt = lines.slice(0, SNIPPET_MAX_LINES).join('\n');
  if (lines.length > SNIPPET_MAX_LINES) {
    excerpt = `${excerpt}...`;
  } else if (excerpt.length > SNIPPET_MAX_CHARS) {
    excerpt = `${excerpt.slice(0, SNIPPET_MAX_CHARS).trimEnd()}...`;
  }
  return excerpt;
}

export function lexicalToSnippet(
  state: SerializedEditorState | Record<string, unknown> | null | undefined,
): string {
  return truncateCommentSnippetPlainText(
    lexicalSerializedStateToPlainText(state),
  );
}

/**
 * Normalize stored HTML to a plain string comparable to lexical plain extraction
 * (for deciding whether truncation would change visible text).
 */
function htmlToApproxSnippetPlain(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li)\s*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function escapeMinimalHtmlPlainText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * HTML fragment suitable for `<%- snippet %>` in email templates:
 * trusts short `renderedHtml` from the client editor; falls back to escaped
 * lexical plain text; when truncation is needed, returns escaped plain snippet.
 */
export function buildCommentEmailSnippetHtml(
  renderedHtml: string | null | undefined,
  lexicalState: Record<string, unknown> | null | undefined,
): string {
  const trimmed = renderedHtml?.trim();
  if (trimmed) {
    const approxPlain = htmlToApproxSnippetPlain(trimmed);
    const truncatedApprox = truncateCommentSnippetPlainText(approxPlain);
    if (truncatedApprox === approxPlain) {
      return trimmed;
    }
    return escapeMinimalHtmlPlainText(truncatedApprox).replace(/\n/g, '<br/>');
  }
  const plain = lexicalToSnippet(lexicalState ?? null);
  return escapeMinimalHtmlPlainText(plain).replace(/\n/g, '<br/>');
}
