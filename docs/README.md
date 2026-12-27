# Panduan Pengguna: Grumpilan for VS Code

Ekstensi resmi Visual Studio Code untuk pengembangan aplikasi menggunakan framework **Grumpilan** (`.grum`, `.grum.js`, `.grum.ts`).

## Fitur Utama

- **Syntax Highlighting Lengkap**
  - Blok `<script>` (JavaScript) dan `<script lang="ts">` (TypeScript) dengan sorotan khusus Runes Grumpilan (`$state`, `$state.raw`, `$state.snapshot`, `$derived`, `$derived.by`, `$effect`, `$props`, `$bindable`).
  - Blok `<style>` dengan sorotan khusus `:global(...)`.
  - Template markup: tag HTML, komponen PascalCase (`<Navbar />`), `<grum:boundary>`, interpolasi `{...}`, event (`onclick={...}`), directive `bind:value` / `bind:checked`, serta blok kontrol `{#if}`, `{:else if}`, `{:else}`, `{/if}`, `{#each}`, `{/each}`, `{#snippet}`, `{/snippet}`, dan `{@render}`.
  - Grammar khusus terisolasi untuk file Universal Reactivity `.grum.js` (`grum-js`) dan `.grum.ts` (`grum-ts`)—**tidak** menyuntik atau aktif pada file `.js`/`.ts` biasa sehingga aman dipakai berdampingan dengan ekstensi JS/TS lain.
- **Auto-Close, Komentar & Code Folding**
  - Penutupan otomatis tanda kurung/kutip (`{}`, `[]`, `()`, `""`, `''`, `` `` ``, `<!-- -->` di `.grum`, `/** */` di `.grum.js`/`.grum.ts`).
  - Toggle komentar otomatis (`<!-- -->` di template `.grum`, `//` & `/* */` di `<script>`, `<style>`, `.grum.js`, dan `.grum.ts`).
  - Folding blok `<script>`, `<style>`, `{#if}...{/if}`, `{#each}...{/each}`, dan `{#snippet}...{/snippet}`.
- **Autocomplete Kontekstual (`Ctrl+Space`)**
  - Saran Runes saat mengetik `$` di dalam `<script>` atau file `.grum.js` / `.grum.ts`.
  - Saran blok template, `<grum:boundary>`, dan `bind:*` saat berada di area markup.
- **Hover Documentation (Bahasa Indonesia)**
  - Arahkan kursor ke Rune atau directive template untuk melihat deskripsi, sintaks, dan contoh kode.
- **Real-Time Diagnostics (Bahasa Indonesia)**
  - Peringatan/error langsung (debounce 250ms) untuk blok `{#if}`/`{#each}`/`{#snippet}` yang belum ditutup atau tidak cocok, duplikasi `<script>`/`<style>`, serta typo `$` Rune (contoh: `$stte` → `$state`).
- **Command Palette**
  - Jalankan **`Grumpilan: Create New Component (.grum)`** (`Ctrl+Shift+P`) untuk membuat komponen `.grum` baru berformat PascalCase beserta boilerplate siap pakai di `src/components/` (atau folder yang dipilih dari Explorer).

## Daftar Code Snippets

Ketik prefix berikut, lalu tekan `Tab` atau `Enter`:

- Di `.grum`: seluruh 11 snippet di bawah ini aktif.
- Di `.grum.js` / `.grum.ts`: hanya snippet Runes (`gstate`, `gderived`, `geffect`, `gprops`, `gbind`) yang aktif.
- Di `.js` / `.ts` biasa: tidak ada snippet atau aktivasi ekstensi.

| Prefix | Kegunaan |
| :--- | :--- |
| `grum` | Kerangka dasar komponen `.grum` (`<script>`, markup, `<style>`) |
| `gstate` | Deklarasi state reaktif (`$state(...)`) |
| `gderived` | Deklarasi nilai turunan reaktif (`$derived(...)`) |
| `geffect` | Efek samping reaktif (`$effect(() => { ... })`) |
| `gprops` | Menerima props komponen (`$props()`) |
| `gbind` | Deklarasi prop two-way binding (`$bindable(...)`) |
| `gif` | Blok kondisional `{#if} ... {:else} ... {/if}` |
| `geach` | Blok perulangan `{#each items as item} ... {/each}` |
| `gsnip` | Definisi snippet reusable `{#snippet name(params)} ... {/snippet}` |
| `grender` | Merender snippet dengan `{@render name(args)}` |
| `gbound` | Membungkus markup dengan `<grum:boundary>` |

## Cara Penggunaan Cepat

1. Buka folder proyek Grumpilan di VS Code dan buka file `.grum`, `.grum.js`, atau `.grum.ts`.
2. Untuk membuat komponen baru, tekan `Ctrl+Shift+P`, pilih **`Grumpilan: Create New Component (.grum)`**, masukkan nama PascalCase (misalnya `UserCard`), lalu tekan `Enter`.
3. Gunakan prefix snippet seperti `grum` atau `gstate` untuk mempercepat penulisan kode.
