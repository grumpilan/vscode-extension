/**
 * Category classification for documented Grumpilan language constructs.
 */
export type GrumDocCategory = 'rune' | 'block' | 'directive' | 'element';

/**
 * Document region in which a Grumpilan construct is valid.
 */
export type GrumDocRegion = 'script' | 'template';

/**
 * Documentation record used by both Hover and Completion providers.
 */
export interface GrumDocEntry {
  /** Exact token name or keyword (for example, `$state` or `#if`). */
  readonly name: string;
  /** Display heading rendered in hover popups. */
  readonly title: string;
  /** Concise explanation of what the construct does. */
  readonly description: string;
  /** Type signature or syntax template. */
  readonly signature: string;
  /** Minimal idiomatic usage example. */
  readonly example: string;
  /** Language identifier used to highlight the example code block. */
  readonly exampleLanguage: 'typescript' | 'grum';
  /** Semantic category of the construct. */
  readonly category: GrumDocCategory;
  /** Region of a `.grum` file where the construct applies. */
  readonly region: GrumDocRegion;
}

/**
 * Centralized catalog of Grumpilan v0.0.1 Runes, template blocks, directives,
 * and built-in elements.
 */
export const GRUM_DOCS: Readonly<Record<string, GrumDocEntry>> = {
  $state: {
    name: '$state',
    title: 'Rune $state',
    description:
      'Mendeklarasikan state reaktif di dalam komponen atau modul. Setiap pembacaan di template, `$derived`, atau `$effect` akan otomatis melacak dependensi.',
    signature: '$state<T>(initialValue: T): T',
    example: 'let count = $state(0);\n\nfunction increment() {\n  count += 1;\n}',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  '$state.raw': {
    name: '$state.raw',
    title: 'Rune $state.raw',
    description:
      'Mendeklarasikan state reaktif dangkal (*shallow*) tanpa deep proxy. Pembaruan reaktif hanya dipicu saat variabel diberi referensi nilai baru.',
    signature: '$state.raw<T>(initialValue: T): T',
    example: 'let items = $state.raw<string[]>([]);\nitems = [...items, "item baru"];',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  '$state.snapshot': {
    name: '$state.snapshot',
    title: 'Rune $state.snapshot',
    description:
      'Membuat salinan biasa (non-reaktif) dari nilai `$state`—berguna saat mengirim state ke API eksternal, logging, atau serialisasi.',
    signature: '$state.snapshot<T>(value: T): T',
    example: 'const user = $state({ name: "Ada" });\nconsole.log($state.snapshot(user));',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  $derived: {
    name: '$derived',
    title: 'Rune $derived',
    description:
      'Mendeklarasikan nilai turunan (*computed*) baca-saja yang otomatis dihitung ulang setiap kali dependensi reaktifnya berubah.',
    signature: '$derived<T>(expression: T): T',
    example: 'let count = $state(2);\nlet doubled = $derived(count * 2);',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  '$derived.by': {
    name: '$derived.by',
    title: 'Rune $derived.by',
    description:
      'Mendeklarasikan nilai turunan reaktif menggunakan fungsi, cocok untuk perhitungan bertahap atau berkondisi.',
    signature: '$derived.by<T>(fn: () => T): T',
    example:
      'let total = $derived.by(() => {\n  return items.reduce((sum, item) => sum + item.price, 0);\n});',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  $effect: {
    name: '$effect',
    title: 'Rune $effect',
    description:
      'Menjalankan efek samping setiap kali dependensi reaktif yang dibaca di dalam callback berubah. Mengembalikan fungsi akan mendaftarkan logika *cleanup*.',
    signature: '$effect(fn: () => void | (() => void)): void',
    example:
      '$effect(() => {\n  document.title = `Jumlah: ${count}`;\n  return () => console.log("cleanup");\n});',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  $props: {
    name: '$props',
    title: 'Rune $props',
    description:
      'Menerima objek props yang dikirim ke komponen `.grum`. Umumnya di-destructure dengan nilai bawaan (*default*) opsional.',
    signature: '$props<T extends Record<string, unknown>>(): T',
    example: 'let { title, count = 0 } = $props();',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  $bindable: {
    name: '$bindable',
    title: 'Rune $bindable',
    description:
      'Menandai sebuah prop di dalam `$props()` agar mendukung *two-way binding* (`bind:prop`) dari komponen induk.',
    signature: '$bindable<T>(fallback?: T): T',
    example: 'let { value = $bindable("") } = $props();',
    exampleLanguage: 'typescript',
    category: 'rune',
    region: 'script',
  },
  '#if': {
    name: '#if',
    title: 'Blok Kontrol {#if}',
    description:
      'Merender markup template secara kondisional saat ekspresi bernilai *truthy*. Mendukung cabang `{:else if}` dan `{:else}`, serta wajib ditutup dengan `{/if}`.',
    signature: '{#if condition} ... {:else if other} ... {:else} ... {/if}',
    example: '{#if count > 0}\n  <p>{count}</p>\n{:else}\n  <p>Kosong</p>\n{/if}',
    exampleLanguage: 'grum',
    category: 'block',
    region: 'template',
  },
  ':else if': {
    name: ':else if',
    title: 'Cabang {:else if}',
    description:
      'Mendefinisikan cabang kondisi tambahan di dalam blok `{#if}` saat kondisi sebelumnya bernilai *falsy*.',
    signature: '{:else if condition}',
    example: '{#if score >= 90}\n  <p>A</p>\n{:else if score >= 80}\n  <p>B</p>\n{/if}',
    exampleLanguage: 'grum',
    category: 'block',
    region: 'template',
  },
  ':else': {
    name: ':else',
    title: 'Cabang {:else}',
    description:
      'Mendefinisikan cabang alternatif (*fallback*) di dalam blok `{#if}` saat seluruh kondisi sebelumnya bernilai *falsy*.',
    signature: '{:else}',
    example: '{#if isReady}\n  <p>Siap</p>\n{:else}\n  <p>Memuat...</p>\n{/if}',
    exampleLanguage: 'grum',
    category: 'block',
    region: 'template',
  },
  '#each': {
    name: '#each',
    title: 'Blok Perulangan {#each}',
    description:
      'Merender blok template untuk setiap elemen dalam array atau iterable. Wajib ditutup dengan `{/each}`.',
    signature: '{#each items as item, index} ... {/each}',
    example: '<ul>\n  {#each items as item}\n    <li>{item}</li>\n  {/each}\n</ul>',
    exampleLanguage: 'grum',
    category: 'block',
    region: 'template',
  },
  '#snippet': {
    name: '#snippet',
    title: 'Potongan Markup {#snippet}',
    description:
      'Mendefinisikan potongan markup template yang dapat digunakan ulang dan dirender memakai `{@render}`. Wajib ditutup dengan `{/snippet}`.',
    signature: '{#snippet name(params)} ... {/snippet}',
    example: '{#snippet badge(label)}\n  <span class="badge">{label}</span>\n{/snippet}',
    exampleLanguage: 'grum',
    category: 'block',
    region: 'template',
  },
  '@render': {
    name: '@render',
    title: 'Directive {@render}',
    description:
      'Merender `{#snippet}` yang sudah dideklarasikan sebelumnya (atau yang dikirim melalui props) dengan argumen opsional.',
    signature: '{@render snippetName(args)}',
    example: '{@render badge("Baru")}',
    exampleLanguage: 'grum',
    category: 'directive',
    region: 'template',
  },
  'grum:boundary': {
    name: 'grum:boundary',
    title: 'Elemen <grum:boundary>',
    description:
      'Elemen bawaan Grumpilan untuk mengisolasi error *runtime* di dalam bagian tertentu pada template komponen.',
    signature: '<grum:boundary> ... </grum:boundary>',
    example: '<grum:boundary>\n  <Widget />\n</grum:boundary>',
    exampleLanguage: 'grum',
    category: 'element',
    region: 'template',
  },
  'bind:value': {
    name: 'bind:value',
    title: 'Directive bind:value',
    description:
      'Membuat *two-way data binding* antara nilai kontrol form (seperti `<input>`, `<textarea>`, atau `<select>`) dengan variabel state reaktif.',
    signature: 'bind:value={stateVar}',
    example: '<input type="text" bind:value={name} />',
    exampleLanguage: 'grum',
    category: 'directive',
    region: 'template',
  },
  'bind:checked': {
    name: 'bind:checked',
    title: 'Directive bind:checked',
    description:
      'Membuat *two-way data binding* antara status centang checkbox dengan variabel boolean reaktif.',
    signature: 'bind:checked={flag}',
    example: '<input type="checkbox" bind:checked={accepted} />',
    exampleLanguage: 'grum',
    category: 'directive',
    region: 'template',
  },
};

/**
 * Canonical list of all supported Grumpilan v0.0.1 Rune identifiers.
 */
export const KNOWN_RUNE_NAMES: readonly string[] = Object.values(GRUM_DOCS)
  .filter((entry) => entry.category === 'rune')
  .map((entry) => entry.name);
