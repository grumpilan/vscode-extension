/**
 * Logical section of a `.grum` single-file component at a given cursor offset.
 */
export type DocumentRegion = 'script' | 'style' | 'template';

/**
 * Character offset range of a top-level `<script>` or `<style>` block.
 */
export interface TagBlockRange {
  /** Whether the block is a `<script>` or `<style>` tag. */
  readonly kind: 'script' | 'style';
  /** Zero-based offset of the `<` starting the opening tag. */
  readonly openStart: number;
  /** Zero-based offset immediately after the `>` ending the opening tag. */
  readonly contentStart: number;
  /** Zero-based offset of the `</` starting the closing tag (or `text.length` if unclosed). */
  readonly contentEnd: number;
  /** Zero-based offset immediately after the closing tag's `>` (or `text.length` if unclosed). */
  readonly closeEnd: number;
  /** True when the tag is self-closing (for example, `<script src="..." />`). */
  readonly selfClosing: boolean;
  /** True when no matching closing tag was found before EOF. */
  readonly unclosed: boolean;
}

/**
 * Determines whether a file path corresponds to a Grumpilan Universal Reactivity
 * module (`.grum.js` or `.grum.ts`).
 *
 * @param fileName - Absolute or relative file path to inspect.
 * @returns `true` if the path ends with `.grum.js` or `.grum.ts` (case-insensitive).
 */
export function isUniversalReactivityFile(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.grum.js') || lower.endsWith('.grum.ts');
}

/**
 * Determines whether a VS Code language ID represents a Grumpilan Universal
 * Reactivity module (`grum-js` or `grum-ts`).
 *
 * @param languageId - VS Code document language identifier.
 * @returns `true` if `languageId` is `grum-js` or `grum-ts`.
 */
export function isUniversalReactivityLanguage(languageId: string): boolean {
  return languageId === 'grum-js' || languageId === 'grum-ts';
}

/**
 * Determines whether a document should be treated as a Grumpilan Universal
 * Reactivity script module (either via language ID or file extension).
 *
 * @param languageId - VS Code document language identifier.
 * @param fileName - Absolute or relative file path of the document.
 * @returns `true` for `.grum.js` / `.grum.ts` modules and `grum-js` / `grum-ts` buffers.
 */
export function isUniversalReactivityDocument(
  languageId: string,
  fileName: string,
): boolean {
  return isUniversalReactivityLanguage(languageId) || isUniversalReactivityFile(fileName);
}

/**
 * Finds the index of the `>` closing an HTML-like opening tag while ignoring
 * `>` characters inside single- or double-quoted attribute values.
 *
 * @param text - Full document text.
 * @param startIndex - Offset right after the tag name.
 * @returns Index of `>` and whether the tag is self-closing, or `null` if unterminated.
 */
function findOpeningTagEnd(
  text: string,
  startIndex: number,
): { readonly gtIndex: number; readonly selfClosing: boolean } | null {
  let quote: '"' | "'" | null = null;

  for (let i = startIndex; i < text.length; i++) {
    const ch = text[i];

    if (quote !== null) {
      if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === '>') {
      let prev = i - 1;
      while (prev >= startIndex && /\s/.test(text[prev])) {
        prev--;
      }
      return { gtIndex: i, selfClosing: text[prev] === '/' };
    }
  }

  return null;
}

/**
 * Finds the matching closing tag (`</script>` or `</style>`) starting from
 * `searchFrom`, skipping comments inside the block body so commented examples
 * do not prematurely terminate the region.
 *
 * @param text - Full document text.
 * @param kind - Block tag name (`script` or `style`).
 * @param searchFrom - Offset immediately after the opening tag's `>`.
 * @returns Closing tag start/end offsets, or `null` if unclosed.
 */
function findClosingTag(
  text: string,
  kind: 'script' | 'style',
  searchFrom: number,
): { readonly contentEnd: number; readonly closeEnd: number } | null {
  const closePattern = kind === 'script' ? /^<\/script\s*>/i : /^<\/style\s*>/i;

  for (let i = searchFrom; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (kind === 'script' && ch === '/' && next === '/') {
      const newline = text.indexOf('\n', i + 2);
      i = newline === -1 ? text.length : newline;
      continue;
    }

    if (ch === '/' && next === '*') {
      const endComment = text.indexOf('*/', i + 2);
      if (endComment === -1) {
        return null;
      }
      i = endComment + 1;
      continue;
    }

    if (ch === '<' && next === '/') {
      const match = closePattern.exec(text.slice(i, i + kind.length + 32));
      if (match !== null) {
        return { contentEnd: i, closeEnd: i + match[0].length };
      }
    }
  }

  return null;
}

/**
 * Scans a `.grum` document for top-level `<script>` and `<style>` blocks,
 * ignoring tags inside HTML comments (`<!-- ... -->`) and avoiding partial tag
 * name matches such as `<scripture>` or `<stylesheet>`.
 *
 * @param text - Full `.grum` document text.
 * @returns Ordered list of discovered `<script>` and `<style>` block ranges.
 */
export function scanTopLevelBlocks(text: string): TagBlockRange[] {
  const blocks: TagBlockRange[] = [];
  const openTagPattern = /^<(script|style)(?=[\s>/])/i;

  let i = 0;
  while (i < text.length) {
    if (text.startsWith('<!--', i)) {
      const commentEnd = text.indexOf('-->', i + 4);
      i = commentEnd === -1 ? text.length : commentEnd + 3;
      continue;
    }

    if (text[i] === '<') {
      const match = openTagPattern.exec(text.slice(i, i + 16));
      if (match !== null) {
        const kind = match[1].toLowerCase() as 'script' | 'style';
        const openEnd = findOpeningTagEnd(text, i + match[0].length);
        if (openEnd === null) {
          blocks.push({
            kind,
            openStart: i,
            contentStart: text.length,
            contentEnd: text.length,
            closeEnd: text.length,
            selfClosing: false,
            unclosed: true,
          });
          break;
        }

        const contentStart = openEnd.gtIndex + 1;
        if (openEnd.selfClosing) {
          blocks.push({
            kind,
            openStart: i,
            contentStart,
            contentEnd: contentStart,
            closeEnd: contentStart,
            selfClosing: true,
            unclosed: false,
          });
          i = contentStart;
          continue;
        }

        const closing = findClosingTag(text, kind, contentStart);
        if (closing === null) {
          blocks.push({
            kind,
            openStart: i,
            contentStart,
            contentEnd: text.length,
            closeEnd: text.length,
            selfClosing: false,
            unclosed: true,
          });
          break;
        }

        blocks.push({
          kind,
          openStart: i,
          contentStart,
          contentEnd: closing.contentEnd,
          closeEnd: closing.closeEnd,
          selfClosing: false,
          unclosed: false,
        });
        i = closing.closeEnd;
        continue;
      }
    }

    i++;
  }

  return blocks;
}

/**
 * Determines whether a UTF-16 character offset in a `.grum` document lies
 * inside a `<script>` body, a `<style>` body, or the template markup region.
 *
 * @param text - Full `.grum` document text.
 * @param offset - Zero-based UTF-16 character offset (clamped to document bounds).
 * @returns `'script'`, `'style'`, or `'template'`.
 */
export function getCursorRegion(text: string, offset: number): DocumentRegion {
  const clamped = Math.max(0, Math.min(offset, text.length));
  const blocks = scanTopLevelBlocks(text);

  for (const block of blocks) {
    if (block.selfClosing) {
      continue;
    }
    if (clamped >= block.contentStart && clamped <= block.contentEnd) {
      return block.kind;
    }
  }

  return 'template';
}
