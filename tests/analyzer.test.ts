import { describe, it } from 'node:test';
import * as assert from 'node:assert/strict';
import {
  getCursorRegion,
  isUniversalReactivityDocument,
  isUniversalReactivityFile,
  isUniversalReactivityLanguage,
} from '../src/utils/document-region';
import { analyzeGrumDocument } from '../src/utils/grum-analyzer';

describe('document-region', () => {
  it('detects script, style, and template regions in a standard .grum file', () => {
    const doc = [
      '<script lang="ts">',
      '  let count = $state(0);',
      '</script>',
      '',
      '<button onclick={() => count++}>{count}</button>',
      '',
      '<style>',
      '  button { color: teal; }',
      '</style>',
    ].join('\n');

    assert.equal(getCursorRegion(doc, doc.indexOf('$state')), 'script');
    assert.equal(getCursorRegion(doc, doc.indexOf('<script')), 'template');
    assert.equal(getCursorRegion(doc, doc.indexOf('<button')), 'template');
    assert.equal(getCursorRegion(doc, doc.indexOf('teal')), 'style');
    assert.equal(getCursorRegion(doc, doc.indexOf('</style>') + 8), 'template');
  });

  it('ignores <script> and <style> inside HTML comments', () => {
    const doc = '<!-- <script>let x = 1;</script> <style>.a{}</style> -->\n<div>hi</div>';
    assert.equal(getCursorRegion(doc, doc.indexOf('let x')), 'template');
    assert.equal(getCursorRegion(doc, doc.indexOf('.a{}')), 'template');
  });

  it('handles unclosed <script> and <style> blocks up to EOF', () => {
    const unclosedScript = '<script>\nlet count = $state(0);';
    assert.equal(getCursorRegion(unclosedScript, unclosedScript.length), 'script');

    const unclosedStyle = '<style>\n.card { padding: 8px;';
    assert.equal(getCursorRegion(unclosedStyle, unclosedStyle.length), 'style');
  });

  it('handles quoted ">" attributes, self-closing scripts, and non-matching tag prefixes', () => {
    const doc = [
      '<script src="./a.js" />',
      '<scripture>text</scripture>',
      '<script data-label="a>b">let a = 1;</script>',
    ].join('\n');

    assert.equal(getCursorRegion(doc, doc.indexOf('text')), 'template');
    assert.equal(getCursorRegion(doc, doc.indexOf('let a')), 'script');
    assert.equal(getCursorRegion(doc, doc.indexOf('a>b')), 'template');
  });

  it('ignores </script> inside JS line and block comments', () => {
    const doc = [
      '<script>',
      '  // </script>',
      '  /* </script> */',
      '  let active = $state(true);',
      '</script>',
    ].join('\n');

    assert.equal(getCursorRegion(doc, doc.indexOf('$state')), 'script');
  });

  it('clamps negative and out-of-bounds offsets', () => {
    const doc = '<div>hello</div>';
    assert.equal(getCursorRegion(doc, -10), 'template');
    assert.equal(getCursorRegion(doc, doc.length + 100), 'template');
  });

  it('detects universal reactivity filenames and language IDs', () => {
    assert.equal(isUniversalReactivityFile('/app/store.grum.js'), true);
    assert.equal(isUniversalReactivityFile('/app/store.grum.TS'), true);
    assert.equal(isUniversalReactivityFile('/app/store.js'), false);
    assert.equal(isUniversalReactivityFile('/app/Counter.grum'), false);
    assert.equal(isUniversalReactivityLanguage('grum-js'), true);
    assert.equal(isUniversalReactivityLanguage('grum-ts'), true);
    assert.equal(isUniversalReactivityLanguage('javascript'), false);
    assert.equal(isUniversalReactivityLanguage('typescript'), false);
    assert.equal(isUniversalReactivityDocument('grum-js', 'Untitled-1'), true);
    assert.equal(isUniversalReactivityDocument('javascript', '/app/index.js'), false);
    assert.equal(isUniversalReactivityDocument('typescript', '/app/index.ts'), false);
  });
});

describe('analyzeGrumDocument', () => {
  it('returns no diagnostics for a valid component using all Runes and blocks', () => {
    const doc = [
      '<script lang="ts">',
      '  let { value = $bindable(""), items = [] } = $props();',
      '  let count = $state(0);',
      '  let rawList = $state.raw<string[]>([]);',
      '  let doubled = $derived(count * 2);',
      '  let summary = $derived.by(() => `${count}:${doubled}`);',
      '  $effect(() => {',
      '    console.log($state.snapshot(rawList), summary, value);',
      '  });',
      '</script>',
      '',
      '<grum:boundary>',
      '  {#snippet badge(text)}',
      '    <span>{text}</span>',
      '  {/snippet}',
      '  {#if count > 0}',
      '    {#each items as item}',
      '      {@render badge(item)}',
      '    {/each}',
      '  {:else}',
      '    <input type="text" bind:value={value} />',
      '    <input type="checkbox" bind:checked={count} />',
      '  {/if}',
      '</grum:boundary>',
      '',
      '<style>',
      '  :global(.badge) { color: blue; }',
      '</style>',
    ].join('\n');

    assert.deepEqual(analyzeGrumDocument(doc), []);
  });

  it('reports unclosed {#if}, {#each}, and {#snippet} blocks', () => {
    const doc = [
      '{#if ready}',
      '  {#each items as item}',
      '    {#snippet row(item)}',
      '      <span>{item}</span>',
    ].join('\n');

    const diags = analyzeGrumDocument(doc);
    assert.equal(diags.length, 3);
    assert.ok(diags.every((d) => d.code === 'unclosed-block' && d.severity === 'error'));
    assert.ok(diags.some((d) => d.message.includes('{#if}')));
    assert.ok(diags.some((d) => d.message.includes('{#each}')));
    assert.ok(diags.some((d) => d.message.includes('{#snippet}')));
  });

  it('reports mismatched and unexpected closing blocks', () => {
    const unexpected = analyzeGrumDocument('<div>{/if}</div>');
    assert.equal(unexpected.length, 1);
    assert.equal(unexpected[0].code, 'unexpected-closing-block');

    const mismatched = analyzeGrumDocument('{#if ok}{/each}');
    assert.equal(mismatched.length, 2);
    assert.ok(mismatched.some((d) => d.code === 'mismatched-closing-block'));
    assert.ok(mismatched.some((d) => d.code === 'unclosed-block'));
  });

  it('reports unclosed outer block when inner block is skipped by closing tag', () => {
    const doc = '{#if outer}{#each items as item}{/if}{/each}';
    const diags = analyzeGrumDocument(doc);
    assert.ok(diags.some((d) => d.code === 'unclosed-block' && d.message.includes('{#each}')));
    assert.ok(diags.some((d) => d.code === 'unexpected-closing-block' && d.message.includes('{/each}')));
  });

  it('ignores template block syntax inside comments, scripts, and styles', () => {
    const doc = [
      '<!-- {#if hidden} -->',
      '<script>',
      '  const tpl = "{#each items as item}";',
      '</script>',
      '<style>',
      '  /* {#snippet foo()} */',
      '</style>',
      '<div>ok</div>',
    ].join('\n');

    assert.deepEqual(analyzeGrumDocument(doc), []);
  });

  it('reports duplicate <script> and <style> tags while ignoring commented tags', () => {
    const doc = [
      '<!-- <script></script> <style></style> -->',
      '<script>let a = 1;</script>',
      '<script>let b = 2;</script>',
      '<style>.a {}</style>',
      '<style>.b {}</style>',
    ].join('\n');

    const diags = analyzeGrumDocument(doc);
    assert.equal(diags.filter((d) => d.code === 'duplicate-script').length, 1);
    assert.equal(diags.filter((d) => d.code === 'duplicate-style').length, 1);
  });

  it('detects probable Rune typos and suggests canonical names', () => {
    const doc = [
      '<script>',
      '  let a = $stte(0);',
      '  let b = $sttae(0);',
      '  let c = $dervied(a * 2);',
      '  let d = $efect(() => {});',
      '  let e = $porps();',
      '  let f = $bindabel("");',
      '  let g = $state.rwa([]);',
      '  let h = $derived.yb(() => a);',
      '</script>',
    ].join('\n');

    const diags = analyzeGrumDocument(doc);
    assert.deepEqual(
      diags.map((d) => d.suggestion),
      ['$state', '$state', '$derived', '$effect', '$props', '$bindable', '$state.raw', '$derived.by'],
    );
    assert.ok(diags.every((d) => d.code === 'unknown-rune' && d.severity === 'warning'));
  });

  it('avoids false positives on non-rune $ identifiers, comments, and strings', () => {
    const doc = [
      '<script>',
      '  // $stte',
      '  /* $dervied */',
      '  const msg = "$stte";',
      '  const $ = () => {};',
      '  const $el = null;',
      '  const $id = 1;',
      '  const $event = {};',
      '  const obj: Record<string, number> = {};',
      '  const my$stte = 2;',
      '  const $$state = 3;',
      '  const nested = `${$stte(0)}`;',
      '  console.log($, $el, $id, $event, obj.$stte, my$stte, $$state, msg, nested);',
      '</script>',
    ].join('\n');

    const diags = analyzeGrumDocument(doc);
    assert.equal(diags.length, 1);
    assert.equal(diags[0].suggestion, '$state');
  });

  it('analyzes .grum.js / .grum.ts files directly with isScriptOnly mode', () => {
    const diags = analyzeGrumDocument('export let count = $stte(0);', { isScriptOnly: true });
    assert.equal(diags.length, 1);
    assert.equal(diags[0].code, 'unknown-rune');
    assert.equal(diags[0].suggestion, '$state');
  });
});
