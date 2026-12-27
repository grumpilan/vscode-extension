# Panduan Developer: Grumpilan for VS Code

Dokumentasi internal untuk pengembangan, pengujian, dan packaging ekstensi `grumpilan-vscode`.

## Prasyarat & Instalasi

- Node.js 18+ (disarankan Node.js 20/24 LTS)
- VS Code `^1.85.0`

```bash
npm install
```

## Struktur Modul Utama

- `src/extension.ts` — entry point `activate()` dan `deactivate()` ekstensi.
- `src/data/grum-docs.ts` — katalog terpusat dokumentasi Runes & directive template (Bahasa Indonesia).
- `src/utils/document-region.ts` — detektor region pure TypeScript (`'script' | 'style' | 'template'`).
- `src/utils/grum-analyzer.ts` — analyzer diagnostics pure TypeScript (tanpa impor `vscode`).
- `src/providers/` — `CompletionItemProvider`, `HoverProvider`, dan `GrumDiagnosticsController`.
- `src/commands/create-component.ts` — handler perintah `grumpilan.createComponent`.
- `syntaxes/` — TextMate grammar terisolasi untuk `grum` (`grum.tmLanguage.json`), `grum-js` (`grum-js.tmLanguage.json`), dan `grum-ts` (`grum-ts.tmLanguage.json`) tanpa `injectTo` ke `source.js`/`source.ts`.
- `snippets/` — code snippets `.grum` (`grum.json`) dan snippet Runes untuk `.grum.js`/`.grum.ts` (`grum-runes.json`).
- `tests/analyzer.test.ts` — unit test berbasis `node:test`.
- `tsconfig.json`, `tsconfig.build.json`, `tsconfig.test.json` — konfigurasi TypeScript (`strict: true`).

## Menjalankan Extension Development Host (`F5`)

1. Buka folder repository ini di VS Code.
2. Tekan `F5` dan pilih konfigurasi **Run Extension** (`.vscode/launch.json`).
3. Tugas pra-peluncuran (`npm: compile`) akan membangun `out/extension.js` secara otomatis lalu membuka jendela **Extension Development Host**.
4. Buka atau buat file `.grum`, `.grum.js`, atau `.grum.ts` untuk memverifikasi syntax highlighting, hover, autocomplete, diagnostics, serta perintah **`Grumpilan: Create New Component (.grum)`**.

## Validasi & Unit Testing

```bash
# Type-check ketat (strict: true)
npx tsc --noEmit

# Cek file JS legacy, kompilasi pure TS, dan jalankan unit test node:test
npm test

# Build bundel produksi ke out/extension.js
npm run compile
```

## Packaging `.vsix` (Pre-Release / Canary)

```bash
npm run compile && npx --yes @vscode/vsce package --pre-release
```

File `.vscodeignore` memastikan `src/`, `tests/`, `docs-dev/`, `tsconfig*.json`, `jsconfig.json`, `scripts/`, `webpack.config.js`, serta dokumen internal (`PRD.md`, `DESIGN.md`, `AGENT.md`, `PROMPT.md`) tidak ikut dikemas ke dalam arsip `.vsix`.

Untuk memeriksa isi paket sebelum publikasi:

```bash
npx --yes @vscode/vsce ls
```
