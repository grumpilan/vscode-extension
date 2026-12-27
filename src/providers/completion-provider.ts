import * as vscode from 'vscode';
import { GRUM_DOCS, type GrumDocEntry } from '../data/grum-docs';
import { getCursorRegion, isUniversalReactivityDocument } from '../utils/document-region';

/**
 * Trigger characters registered for Grumpilan autocompletion.
 */
export const COMPLETION_TRIGGER_CHARACTERS: readonly string[] = ['$', '{', ':', '<'];

/**
 * Snippet templates inserted when a Rune completion item is accepted.
 */
const RUNE_SNIPPETS: Readonly<Record<string, string>> = {
  $state: '\\$state(${1:initialValue})',
  '$state.raw': '\\$state.raw(${1:initialValue})',
  '$state.snapshot': '\\$state.snapshot(${1:state})',
  $derived: '\\$derived(${1:expression})',
  '$derived.by': '\\$derived.by(() => {\n\t$1\n})',
  $effect: '\\$effect(() => {\n\t$1\n})',
  $props: '\\$props()',
  '$bindable': '\\$bindable(${1:fallback})',
};

/**
 * Snippet templates inserted when a template block, element, or directive item
 * is accepted.
 */
const TEMPLATE_SNIPPETS: Readonly<Record<string, { readonly label: string; readonly insertText: string; readonly kind: vscode.CompletionItemKind }>> = {
  '#if': {
    label: '{#if}',
    insertText: '{#if ${1:condition}}\n\t$2\n{/if}',
    kind: vscode.CompletionItemKind.Snippet,
  },
  ':else if': {
    label: '{:else if}',
    insertText: '{:else if ${1:condition}}\n\t$2',
    kind: vscode.CompletionItemKind.Keyword,
  },
  ':else': {
    label: '{:else}',
    insertText: '{:else}\n\t$1',
    kind: vscode.CompletionItemKind.Keyword,
  },
  '#each': {
    label: '{#each}',
    insertText: '{#each ${1:items} as ${2:item}}\n\t$3\n{/each}',
    kind: vscode.CompletionItemKind.Snippet,
  },
  '#snippet': {
    label: '{#snippet}',
    insertText: '{#snippet ${1:name}(${2:params})}\n\t$3\n{/snippet}',
    kind: vscode.CompletionItemKind.Snippet,
  },
  '@render': {
    label: '{@render}',
    insertText: '{@render ${1:name}(${2:args})}',
    kind: vscode.CompletionItemKind.Keyword,
  },
  'grum:boundary': {
    label: '<grum:boundary>',
    insertText: '<grum:boundary>\n\t$1\n</grum:boundary>',
    kind: vscode.CompletionItemKind.Class,
  },
  'bind:value': {
    label: 'bind:value',
    insertText: 'bind:value={${1:value}}',
    kind: vscode.CompletionItemKind.Property,
  },
  'bind:checked': {
    label: 'bind:checked',
    insertText: 'bind:checked={${1:checked}}',
    kind: vscode.CompletionItemKind.Property,
  },
};

/**
 * Formats a documentation entry as Markdown for completion popup details.
 *
 * @param entry - Documentation metadata for the completion item.
 * @returns Formatted `vscode.MarkdownString` containing description and example.
 */
function buildCompletionMarkdown(entry: GrumDocEntry): vscode.MarkdownString {
  const markdown = new vscode.MarkdownString();
  markdown.appendMarkdown(`${entry.description}\n\n`);
  markdown.appendCodeblock(entry.example, entry.exampleLanguage);
  return markdown;
}

/**
 * Computes the replacement range for a regex match anchored to the end of the
 * line text immediately preceding the cursor.
 *
 * @param linePrefix - Text on the current line from column `0` to the cursor.
 * @param position - Current cursor position.
 * @param pattern - Pattern ending with `$` matching the typed prefix to replace.
 * @returns Replacement `vscode.Range`, or `undefined` when no prefix matches.
 */
function matchPrefixRange(
  linePrefix: string,
  position: vscode.Position,
  pattern: RegExp,
): vscode.Range | undefined {
  const match = pattern.exec(linePrefix);
  if (match === null) {
    return undefined;
  }
  const startChar = position.character - match[0].length;
  return new vscode.Range(position.line, startChar, position.line, position.character);
}

/**
 * Context-aware `CompletionItemProvider` for `.grum`, `.grum.js`, and `.grum.ts`
 * files. Suggests Grumpilan Runes inside script regions and template blocks or
 * directives inside markup regions.
 */
export class GrumCompletionProvider implements vscode.CompletionItemProvider {
  /**
   * Provides Grumpilan completion items appropriate for the cursor's region.
   *
   * @param document - Active text document.
   * @param position - Cursor position where completion was invoked.
   * @returns Array of matching `vscode.CompletionItem` entries.
   */
  public provideCompletionItems(
    document: vscode.TextDocument,
    position: vscode.Position,
  ): vscode.CompletionItem[] {
    const universal = isUniversalReactivityDocument(document.languageId, document.fileName);
    if (!universal && document.languageId !== 'grum') {
      return [];
    }

    const region = universal
      ? 'script'
      : getCursorRegion(document.getText(), document.offsetAt(position));

    if (region === 'style') {
      return [];
    }

    const linePrefix = document.lineAt(position.line).text.slice(0, position.character);

    if (region === 'script') {
      return this.provideRuneCompletions(linePrefix, position);
    }

    return this.provideTemplateCompletions(linePrefix, position);
  }

  /**
   * Builds completion items for Grumpilan Runes inside `<script>` or Universal
   * Reactivity modules.
   *
   * @param linePrefix - Line text before the cursor.
   * @param position - Current cursor position.
   * @returns Rune completion items.
   */
  private provideRuneCompletions(
    linePrefix: string,
    position: vscode.Position,
  ): vscode.CompletionItem[] {
    const replaceRange = matchPrefixRange(linePrefix, position, /\$[A-Za-z0-9_.]*$/);
    const items: vscode.CompletionItem[] = [];

    for (const entry of Object.values(GRUM_DOCS)) {
      if (entry.region !== 'script') {
        continue;
      }

      const item = new vscode.CompletionItem(entry.name, vscode.CompletionItemKind.Function);
      item.detail = entry.signature;
      item.documentation = buildCompletionMarkdown(entry);
      item.filterText = entry.name;
      item.insertText = new vscode.SnippetString(RUNE_SNIPPETS[entry.name] ?? `\\${entry.name}`);
      if (replaceRange !== undefined) {
        item.range = replaceRange;
      }
      items.push(item);
    }

    return items;
  }

  /**
   * Builds completion items for Grumpilan template blocks, `<grum:boundary>`,
   * and `bind:*` directives inside markup regions.
   *
   * @param linePrefix - Line text before the cursor.
   * @param position - Current cursor position.
   * @returns Template completion items.
   */
  private provideTemplateCompletions(
    linePrefix: string,
    position: vscode.Position,
  ): vscode.CompletionItem[] {
    const braceRange = matchPrefixRange(linePrefix, position, /\{[#@:]?[A-Za-z\s]*$/);
    const elementRange = matchPrefixRange(linePrefix, position, /<[A-Za-z:]*$/);
    const bindRange = matchPrefixRange(linePrefix, position, /\bbind(?::[A-Za-z]*)?$/);
    const items: vscode.CompletionItem[] = [];

    for (const entry of Object.values(GRUM_DOCS)) {
      if (entry.region !== 'template') {
        continue;
      }

      const template = TEMPLATE_SNIPPETS[entry.name];
      if (template === undefined) {
        continue;
      }

      const item = new vscode.CompletionItem(template.label, template.kind);
      item.detail = entry.signature;
      item.documentation = buildCompletionMarkdown(entry);
      item.insertText = new vscode.SnippetString(template.insertText);

      if (entry.name.startsWith('bind:')) {
        item.filterText = entry.name;
        if (bindRange !== undefined) {
          item.range = bindRange;
        }
      } else if (entry.name === 'grum:boundary') {
        item.filterText = '<grum:boundary>';
        if (elementRange !== undefined) {
          item.range = elementRange;
        }
      } else {
        item.filterText = template.label;
        if (braceRange !== undefined) {
          item.range = braceRange;
        }
      }

      items.push(item);
    }

    return items;
  }
}
