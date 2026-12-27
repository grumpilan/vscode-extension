import * as vscode from 'vscode';
import { GRUM_DOCS, type GrumDocEntry } from '../data/grum-docs';
import {
  getCursorRegion,
  isUniversalReactivityDocument,
  scanTopLevelBlocks,
} from '../utils/document-region';
import { isInsideScriptCommentOrString } from '../utils/grum-analyzer';

/**
 * Formats a `GrumDocEntry` into rich Markdown for VS Code hover popups.
 *
 * @param entry - Documentation record to render.
 * @returns Formatted `vscode.MarkdownString`.
 */
function createHoverMarkdown(entry: GrumDocEntry): vscode.MarkdownString {
  const markdown = new vscode.MarkdownString();
  markdown.appendMarkdown(`### ${entry.title}\n\n`);
  markdown.appendMarkdown(`${entry.description}\n\n`);
  markdown.appendMarkdown('**Sintaks**\n');
  markdown.appendCodeblock(entry.signature, entry.exampleLanguage);
  markdown.appendMarkdown('**Contoh**\n');
  markdown.appendCodeblock(entry.example, entry.exampleLanguage);
  return markdown;
}

/**
 * Resolves a dotted or plain Grumpilan Rune token under the cursor inside a
 * script slice.
 *
 * @param lineText - Full text of the line under the cursor.
 * @param character - Zero-based cursor column inside `lineText`.
 * @returns Matched documentation key and column bounds, or `null` if unmatched.
 */
function resolveRuneAtColumn(
  lineText: string,
  character: number,
): { readonly key: string; readonly start: number; readonly end: number } | null {
  let start = character;
  while (start > 0 && /[A-Za-z0-9_$.]/.test(lineText[start - 1])) {
    start--;
  }
  let end = character;
  while (end < lineText.length && /[A-Za-z0-9_$.]/.test(lineText[end])) {
    end++;
  }

  const segment = lineText.slice(start, end);
  const dollarIndex = segment.indexOf('$');
  if (dollarIndex === -1) {
    return null;
  }

  const tokenStart = start + dollarIndex;
  const prevChar = tokenStart > 0 ? lineText[tokenStart - 1] : '';
  if (prevChar && /[.\w$]/.test(prevChar)) {
    return null;
  }

  const rawToken = lineText.slice(tokenStart, end);
  const dottedKeys = ['$state.raw', '$state.snapshot', '$derived.by'];
  for (const key of dottedKeys) {
    if (rawToken === key || (rawToken.startsWith(key) && !/[A-Za-z0-9_]/.test(rawToken[key.length] ?? ''))) {
      return { key, start: tokenStart, end: tokenStart + key.length };
    }
  }

  const baseMatch = /^\$[A-Za-z_][A-Za-z0-9_]*/.exec(rawToken);
  if (baseMatch !== null && Object.prototype.hasOwnProperty.call(GRUM_DOCS, baseMatch[0])) {
    return { key: baseMatch[0], start: tokenStart, end: tokenStart + baseMatch[0].length };
  }

  return null;
}

/**
 * Resolves a Grumpilan template block keyword, built-in element, or directive
 * under the cursor inside a template line.
 *
 * @param lineText - Full text of the line under the cursor.
 * @param character - Zero-based cursor column inside `lineText`.
 * @returns Matched documentation key and column bounds, or `null` if unmatched.
 */
function resolveTemplateTokenAtColumn(
  lineText: string,
  character: number,
): { readonly key: string; readonly start: number; readonly end: number } | null {
  const tokenPattern = /\{(#if|:else\s+if|:else|#each|#snippet|@render)\b|\b(grum:boundary|bind:value|bind:checked)\b/g;

  let match: RegExpExecArray | null;
  while ((match = tokenPattern.exec(lineText)) !== null) {
    if (match[1] !== undefined) {
      const start = match.index + 1;
      const end = start + match[1].length;
      if (character >= start && character <= end) {
        const normalizedKey = match[1].replace(/\s+/g, ' ');
        return { key: normalizedKey, start, end };
      }
    } else if (match[2] !== undefined) {
      const start = match.index;
      const end = start + match[2].length;
      if (character >= start && character <= end) {
        return { key: match[2], start, end };
      }
    }
  }

  return null;
}

/**
 * Context-aware `HoverProvider` displaying Markdown documentation from
 * `GRUM_DOCS` for Grumpilan Runes and template directives.
 */
export class GrumHoverProvider implements vscode.HoverProvider {
  /**
   * Provides hover documentation for the Grumpilan token at `position`.
   *
   * @param document - Active text document.
   * @param position - Hovered cursor position.
   * @returns A `vscode.Hover` instance, or `null` when no documented token matches.
   */
  public provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): vscode.Hover | null {
    const universal = isUniversalReactivityDocument(document.languageId, document.fileName);
    if (!universal && document.languageId !== 'grum') {
      return null;
    }

    const text = document.getText();
    const offset = document.offsetAt(position);
    const region = universal ? 'script' : getCursorRegion(text, offset);

    if (region === 'style') {
      return null;
    }

    const lineText = document.lineAt(position.line).text;

    if (region === 'script') {
      if (universal) {
        if (isInsideScriptCommentOrString(text, offset)) {
          return null;
        }
      } else {
        const block = scanTopLevelBlocks(text).find(
          (entry) =>
            entry.kind === 'script' &&
            !entry.selfClosing &&
            offset >= entry.contentStart &&
            offset <= entry.contentEnd,
        );
        if (
          block !== undefined &&
          isInsideScriptCommentOrString(
            text.slice(block.contentStart, block.contentEnd),
            offset - block.contentStart,
          )
        ) {
          return null;
        }
      }

      const resolved = resolveRuneAtColumn(lineText, position.character);
      if (resolved === null) {
        return null;
      }

      const entry = GRUM_DOCS[resolved.key];
      if (entry === undefined) {
        return null;
      }

      const range = new vscode.Range(position.line, resolved.start, position.line, resolved.end);
      return new vscode.Hover(createHoverMarkdown(entry), range);
    }

    const resolved = resolveTemplateTokenAtColumn(lineText, position.character);
    if (resolved === null) {
      return null;
    }

    const entry = GRUM_DOCS[resolved.key];
    if (entry === undefined) {
      return null;
    }

    const range = new vscode.Range(position.line, resolved.start, position.line, resolved.end);
    return new vscode.Hover(createHoverMarkdown(entry), range);
  }
}
