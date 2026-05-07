import {
  lexicalToSnippet,
  truncateCommentSnippetPlainText,
} from '@modules/operation-plan/helpers/lexical-plain-text.helper';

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
