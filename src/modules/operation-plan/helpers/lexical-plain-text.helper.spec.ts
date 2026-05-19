import {
  buildCommentEmailSnippetHtml,
  lexicalSerializedStateToPlainText,
  lexicalToSnippet,
  truncateCommentSnippetPlainText,
} from './lexical-plain-text.helper';

describe('lexical-plain-text.helper', () => {
  const sampleLexical: Record<string, unknown> = {
    root: {
      children: [
        {
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: 'Hello ',
              type: 'text',
              version: 1,
            },
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: 'world',
              type: 'text',
              version: 1,
            },
          ],
          direction: 'ltr',
          format: '',
          indent: 0,
          type: 'paragraph',
          version: 1,
        },
        {
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: 'Next line',
              type: 'text',
              version: 1,
            },
          ],
          direction: 'ltr',
          format: '',
          indent: 0,
          type: 'paragraph',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };

  it('lexicalSerializedStateToPlainText joins paragraphs with newlines', () => {
    const out = lexicalSerializedStateToPlainText(sampleLexical);
    expect(out).toContain('Hello');
    expect(out).toContain('world');
    expect(out).toContain('Next line');
  });

  it('truncateCommentSnippetPlainText adds ellipsis when over two lines', () => {
    const long = 'a\nb\nc\nd';
    expect(truncateCommentSnippetPlainText(long).endsWith('...')).toBe(true);
  });

  it('lexicalToSnippet returns non-empty string for sample', () => {
    const s = lexicalToSnippet(sampleLexical);
    expect(s.length).toBeGreaterThan(0);
  });
});

describe('buildCommentEmailSnippetHtml', () => {
  const sampleLexical: Record<string, unknown> = {
    root: {
      children: [
        {
          children: [
            {
              detail: 0,
              format: 0,
              mode: 'normal',
              style: '',
              text: 'Hello',
              type: 'text',
              version: 1,
            },
          ],
          direction: 'ltr',
          format: '',
          indent: 0,
          type: 'paragraph',
          version: 1,
        },
      ],
      direction: 'ltr',
      format: '',
      indent: 0,
      type: 'root',
      version: 1,
    },
  };

  it('returns trusted short HTML unchanged', () => {
    const html =
      '<span style="color:#00736e;font-weight:bold">@User</span> Hello';
    expect(buildCommentEmailSnippetHtml(html, null)).toBe(html);
  });

  it('falls back to escaped lexical plain when renderedHtml absent', () => {
    expect(buildCommentEmailSnippetHtml(undefined, sampleLexical)).toBe(
      'Hello',
    );
  });

  it('uses escaped plain truncation when stripped text exceeds snippet limit', () => {
    const longPlain = 'x'.repeat(400);
    const html = `<p>${longPlain}</p>`;
    const out = buildCommentEmailSnippetHtml(html, null);
    expect(/^x+...\s*$/.test(out)).toBe(true);
    expect(/</.test(out)).toBe(false);
  });
});
