import { KNOWN_RUNE_NAMES } from '../data/grum-docs';
import { scanTopLevelBlocks } from './document-region';

/**
 * Severity level for a Grumpilan diagnostic independent of the VS Code API.
 */
export type GrumDiagnosticSeverity = 'error' | 'warning';

/**
 * Machine-readable code identifying a Grumpilan diagnostic rule.
 */
export type GrumDiagnosticCode =
  | 'unclosed-block'
  | 'unexpected-closing-block'
  | 'mismatched-closing-block'
  | 'duplicate-script'
  | 'duplicate-style'
  | 'unknown-rune';

/**
 * Structured diagnostic produced by pure-TypeScript Grumpilan document analysis.
 */
export interface GrumDiagnostic {
  /** Machine-readable diagnostic rule identifier. */
  readonly code: GrumDiagnosticCode;
  /** Human-readable diagnostic message. */
  readonly message: string;
  /** Diagnostic severity mapped to VS Code diagnostic severities. */
  readonly severity: GrumDiagnosticSeverity;
  /** Zero-based inclusive UTF-16 start offset in the document text. */
  readonly start: number;
  /** Zero-based exclusive UTF-16 end offset in the document text. */
  readonly end: number;
  /** Optional suggested replacement token (for example, a corrected Rune name). */
  readonly suggestion?: string;
}

/**
 * Optional configuration controlling how `analyzeGrumDocument` parses its input.
 */
export interface AnalyzeGrumOptions {
  /**
   * When `true`, analyzes the entire text as a JavaScript/TypeScript script
   * module (for `.grum.js` / `.grum.ts` Universal Reactivity files).
   */
  readonly isScriptOnly?: boolean;
}

/**
 * Control-flow and snippet block kinds tracked for matching open/close tags.
 */
type BlockKind = 'if' | 'each' | 'snippet';

/**
 * Active stack entry for an opened template block.
 */
interface OpenBlockEntry {
  readonly kind: BlockKind;
  readonly start: number;
  readonly end: number;
}

/**
 * Scanner state entry used when skipping comments and string literals in JS/TS.
 */
interface ScriptScanFrame {
  readonly type: 'code' | 'lineComment' | 'blockComment' | 'string' | 'template' | 'templateExpr';
  readonly quote?: '"' | "'";
  braceDepth?: number;
}

/**
 * Lookup set of canonical Grumpilan Rune identifiers (with leading `$`).
 */
const KNOWN_RUNE_SET: ReadonlySet<string> = new Set(KNOWN_RUNE_NAMES);

/**
 * Computes optimal string alignment (Damerau-Levenshtein) distance so single
 * adjacent transpositions such as `$sttae` vs `$state` count as distance `1`.
 *
 * @param a - First string to compare.
 * @param b - Second string to compare.
 * @returns Edit distance between `a` and `b`.
 */
function damerauLevenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = 0; i <= m; i++) {
    dp[i][0] = i;
  }
  for (let j = 0; j <= n; j++) {
    dp[0][j] = j;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = best;
    }
  }

  return dp[m][n];
}

/**
 * Returns the closest known Grumpilan Rune for a suspected typo token, or
 * `null` when the token does not closely resemble any Rune.
 *
 * @param token - Candidate identifier starting with `$` (for example, `$stte`).
 * @returns Suggested canonical Rune name, or `null` if no close match exists.
 */
export function findClosestRune(token: string): string | null {
  if (!token.startsWith('$') || KNOWN_RUNE_SET.has(token)) {
    return null;
  }

  const candidate = token.toLowerCase();
  let bestRune: string | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const rune of KNOWN_RUNE_NAMES) {
    const runeLower = rune.toLowerCase();
    const maxDistance = runeLower.length <= 7 ? 1 : 2;
    const distance = damerauLevenshtein(candidate, runeLower);

    if (distance > 0 && distance <= maxDistance && distance < bestDistance) {
      bestDistance = distance;
      bestRune = rune;
    }
  }

  return bestRune;
}

/**
 * Checks whether a UTF-16 offset inside a JS/TS script slice lies inside a
 * comment or non-interpolated string literal.
 *
 * @param scriptText - JS/TS source text to scan.
 * @param targetOffset - Zero-based offset relative to `scriptText`.
 * @returns `true` if `targetOffset` is inside a comment or literal string body.
 */
export function isInsideScriptCommentOrString(scriptText: string, targetOffset: number): boolean {
  const limit = Math.max(0, Math.min(targetOffset, scriptText.length));
  const stack: ScriptScanFrame[] = [{ type: 'code' }];

  for (let i = 0; i < limit; i++) {
    const frame = stack[stack.length - 1];
    const ch = scriptText[i];
    const next = scriptText[i + 1];

    if (frame.type === 'lineComment') {
      if (ch === '\n' || ch === '\r') {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'blockComment') {
      if (ch === '*' && next === '/') {
        stack.pop();
        i++;
      }
      continue;
    }

    if (frame.type === 'string') {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === frame.quote) {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'template') {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '$' && next === '{') {
        stack.push({ type: 'templateExpr', braceDepth: 0 });
        i++;
        continue;
      }
      if (ch === '`') {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'templateExpr') {
      if (ch === '{') {
        frame.braceDepth = (frame.braceDepth ?? 0) + 1;
        continue;
      }
      if (ch === '}') {
        if ((frame.braceDepth ?? 0) > 0) {
          frame.braceDepth = (frame.braceDepth ?? 0) - 1;
        } else {
          stack.pop();
        }
        continue;
      }
    }

    if (ch === '/' && next === '/') {
      stack.push({ type: 'lineComment' });
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      stack.push({ type: 'blockComment' });
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      stack.push({ type: 'string', quote: ch });
      continue;
    }
    if (ch === '`') {
      stack.push({ type: 'template' });
    }
  }

  const finalFrame = stack[stack.length - 1];
  return finalFrame.type !== 'code' && finalFrame.type !== 'templateExpr';
}

/**
 * Scans a JS/TS source slice for probable typos of Grumpilan `$` Runes while
 * skipping comments, literal strings, and property/identifier suffixes.
 *
 * @param scriptText - JS/TS source slice to analyze.
 * @param baseOffset - Offset of `scriptText` inside the full document.
 * @param diagnostics - Destination array receiving discovered diagnostics.
 */
function analyzeScriptRunes(
  scriptText: string,
  baseOffset: number,
  diagnostics: GrumDiagnostic[],
): void {
  const stack: ScriptScanFrame[] = [{ type: 'code' }];
  const runeCandidatePattern = /\$([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?)/y;

  for (let i = 0; i < scriptText.length; i++) {
    const frame = stack[stack.length - 1];
    const ch = scriptText[i];
    const next = scriptText[i + 1];

    if (frame.type === 'lineComment') {
      if (ch === '\n' || ch === '\r') {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'blockComment') {
      if (ch === '*' && next === '/') {
        stack.pop();
        i++;
      }
      continue;
    }

    if (frame.type === 'string') {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === frame.quote) {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'template') {
      if (ch === '\\') {
        i++;
        continue;
      }
      if (ch === '$' && next === '{') {
        stack.push({ type: 'templateExpr', braceDepth: 0 });
        i++;
        continue;
      }
      if (ch === '`') {
        stack.pop();
      }
      continue;
    }

    if (frame.type === 'templateExpr') {
      if (ch === '{') {
        frame.braceDepth = (frame.braceDepth ?? 0) + 1;
        continue;
      }
      if (ch === '}') {
        if ((frame.braceDepth ?? 0) > 0) {
          frame.braceDepth = (frame.braceDepth ?? 0) - 1;
        } else {
          stack.pop();
        }
        continue;
      }
    }

    if (ch === '/' && next === '/') {
      stack.push({ type: 'lineComment' });
      i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      stack.push({ type: 'blockComment' });
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      stack.push({ type: 'string', quote: ch });
      continue;
    }
    if (ch === '`') {
      stack.push({ type: 'template' });
      continue;
    }

    if (ch === '$') {
      const prev = i > 0 ? scriptText[i - 1] : '';
      if (prev && /[.\w$]/.test(prev)) {
        continue;
      }

      runeCandidatePattern.lastIndex = i;
      const match = runeCandidatePattern.exec(scriptText);
      if (match === null) {
        continue;
      }

      const token = match[0];
      const suggestion = findClosestRune(token);
      if (suggestion !== null) {
        diagnostics.push({
          code: 'unknown-rune',
          message: `Rune Grumpilan '${token}' tidak dikenal. Maksud Anda '${suggestion}'?`,
          severity: 'warning',
          start: baseOffset + i,
          end: baseOffset + i + token.length,
          suggestion,
        });
      }
      i += token.length - 1;
    }
  }
}

/**
 * Scans template markup ranges (outside `<script>`, `<style>`, and HTML
 * comments) for unclosed, mismatched, or unexpected `{#if}`, `{#each}`, and
 * `{#snippet}` blocks.
 *
 * @param text - Full `.grum` document text.
 * @param blockedRanges - Ranges occupied by `<script>` and `<style>` blocks.
 * @param diagnostics - Destination array receiving discovered diagnostics.
 */
function analyzeTemplateBlocks(
  text: string,
  blockedRanges: readonly { readonly openStart: number; readonly closeEnd: number }[],
  diagnostics: GrumDiagnostic[],
): void {
  const stack: OpenBlockEntry[] = [];
  const openPattern = /\{#(if|each|snippet)(?=[\s}])/y;
  const closePattern = /\{\/(if|each|snippet)\s*\}/y;

  let blockIndex = 0;
  let i = 0;

  while (i < text.length) {
    while (blockIndex < blockedRanges.length && blockedRanges[blockIndex].closeEnd <= i) {
      blockIndex++;
    }
    if (
      blockIndex < blockedRanges.length &&
      i >= blockedRanges[blockIndex].openStart &&
      i < blockedRanges[blockIndex].closeEnd
    ) {
      i = blockedRanges[blockIndex].closeEnd;
      continue;
    }

    if (text.startsWith('<!--', i)) {
      const commentEnd = text.indexOf('-->', i + 4);
      i = commentEnd === -1 ? text.length : commentEnd + 3;
      continue;
    }

    if (text[i] === '{') {
      openPattern.lastIndex = i;
      const openMatch = openPattern.exec(text);
      if (openMatch !== null) {
        const kind = openMatch[1] as BlockKind;
        stack.push({
          kind,
          start: i,
          end: i + openMatch[0].length,
        });
        i += openMatch[0].length;
        continue;
      }

      closePattern.lastIndex = i;
      const closeMatch = closePattern.exec(text);
      if (closeMatch !== null) {
        const kind = closeMatch[1] as BlockKind;
        const closeStart = i;
        const closeEnd = i + closeMatch[0].length;
        const top = stack[stack.length - 1];

        if (top === undefined) {
          diagnostics.push({
            code: 'unexpected-closing-block',
            message: `Blok penutup '{/${kind}}' tidak terduga karena tidak memiliki pembuka '{#${kind}}'.`,
            severity: 'error',
            start: closeStart,
            end: closeEnd,
          });
        } else if (top.kind !== kind) {
          let matchingIndex = -1;
          for (let idx = stack.length - 1; idx >= 0; idx--) {
            if (stack[idx].kind === kind) {
              matchingIndex = idx;
              break;
            }
          }
          if (matchingIndex === -1) {
            diagnostics.push({
              code: 'mismatched-closing-block',
              message: `Blok penutup '{/${kind}}' tidak cocok; seharusnya '{/${top.kind}}'.`,
              severity: 'error',
              start: closeStart,
              end: closeEnd,
            });
          } else {
            while (stack.length - 1 > matchingIndex) {
              const unclosed = stack.pop();
              if (unclosed !== undefined) {
                diagnostics.push({
                  code: 'unclosed-block',
                  message: `Blok '{#${unclosed.kind}}' belum ditutup. Tambahkan '{/${unclosed.kind}}' sebelum '{/${kind}}'.`,
                  severity: 'error',
                  start: unclosed.start,
                  end: unclosed.end,
                });
              }
            }
            stack.pop();
          }
        } else {
          stack.pop();
        }

        i = closeEnd;
        continue;
      }
    }

    i++;
  }

  for (const unclosed of stack) {
    diagnostics.push({
      code: 'unclosed-block',
      message: `Blok '{#${unclosed.kind}}' belum ditutup. Harapkan '{/${unclosed.kind}}'.`,
      severity: 'error',
      start: unclosed.start,
      end: unclosed.end,
    });
  }
}

/**
 * Analyzes a Grumpilan document in pure TypeScript (without depending on the
 * VS Code runtime API) and returns structural and Rune diagnostics.
 *
 * Detects:
 * - Unclosed, mismatched, or unexpected `{#if}`, `{#each}`, and `{#snippet}` blocks.
 * - Duplicate `<script>` or `<style>` blocks in a single `.grum` file.
 * - Probable typos of Grumpilan `$` Runes (for example, `$stte` → `$state`).
 *
 * @param text - Full document source text.
 * @param options - Optional mode flags (for example, `{ isScriptOnly: true }` for `.grum.js`/`.grum.ts`).
 * @returns List of discovered diagnostics ordered by analysis pass.
 */
export function analyzeGrumDocument(
  text: string,
  options: AnalyzeGrumOptions = {},
): GrumDiagnostic[] {
  const diagnostics: GrumDiagnostic[] = [];

  if (options.isScriptOnly) {
    analyzeScriptRunes(text, 0, diagnostics);
    return diagnostics;
  }

  const blocks = scanTopLevelBlocks(text);
  let scriptCount = 0;
  let styleCount = 0;

  for (const block of blocks) {
    if (block.kind === 'script') {
      scriptCount++;
      if (scriptCount > 1) {
        diagnostics.push({
          code: 'duplicate-script',
          message: 'Blok <script> duplikat. Setiap komponen .grum hanya boleh memiliki satu tag <script>.',
          severity: 'error',
          start: block.openStart,
          end: Math.min(block.openStart + '<script'.length, text.length),
        });
      }
      if (!block.selfClosing) {
        analyzeScriptRunes(
          text.slice(block.contentStart, block.contentEnd),
          block.contentStart,
          diagnostics,
        );
      }
    } else {
      styleCount++;
      if (styleCount > 1) {
        diagnostics.push({
          code: 'duplicate-style',
          message: 'Blok <style> duplikat. Setiap komponen .grum hanya boleh memiliki satu tag <style>.',
          severity: 'error',
          start: block.openStart,
          end: Math.min(block.openStart + '<style'.length, text.length),
        });
      }
    }
  }

  analyzeTemplateBlocks(text, blocks, diagnostics);

  return diagnostics;
}
