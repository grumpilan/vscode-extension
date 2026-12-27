import * as path from 'path';
import * as vscode from 'vscode';

/**
 * Command identifier registered for creating a new Grumpilan component file.
 */
export const CREATE_COMPONENT_COMMAND = 'grumpilan.createComponent';

/**
 * Regular expression enforcing valid PascalCase component names.
 */
const PASCAL_CASE_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

/**
 * Converts a PascalCase identifier into kebab-case for scoped CSS class names.
 *
 * @param name - Valid PascalCase component name (for example, `UserCard`).
 * @returns Kebab-case CSS class name (for example, `user-card`).
 */
export function toKebabCase(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();
}

/**
 * Generates clean boilerplate content for a new `.grum` component.
 *
 * @param componentName - Valid PascalCase component name.
 * @returns Complete `.grum` single-file component source text.
 */
export function buildComponentTemplate(componentName: string): string {
  const className = toKebabCase(componentName);
  return [
    '<script lang="ts">',
    `  let { title = '${componentName}' } = $props();`,
    '  let count = $state(0);',
    '</script>',
    '',
    `<section class="${className}">`,
    '  <h2>{title}</h2>',
    '  <p>Nilai: {count}</p>',
    '  <button onclick={() => (count += 1)}>Tambah</button>',
    '</section>',
    '',
    '<style>',
    `  .${className} {`,
    '    padding: 1rem;',
    '  }',
    '</style>',
    '',
  ].join('\n');
}

/**
 * Validates a proposed Grumpilan component name.
 *
 * @param rawValue - Raw input entered by the user.
 * @returns Error message in Indonesian if invalid, or `undefined` when valid.
 */
export function validateComponentName(rawValue: string): string | undefined {
  const trimmed = rawValue.trim();
  if (trimmed.length === 0) {
    return 'Nama komponen wajib diisi.';
  }
  if (!PASCAL_CASE_PATTERN.test(trimmed)) {
    return 'Nama komponen harus berformat PascalCase tanpa ekstensi (contoh: UserCard, Counter).';
  }
  return undefined;
}

/**
 * Checks whether a URI already exists on the workspace filesystem.
 *
 * @param uri - Target file or directory URI.
 * @returns `true` if `stat` succeeds, otherwise `false`.
 */
async function uriExists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}

/**
 * Resolves the target directory for the newly created `.grum` component.
 * Prefers a context-menu URI when provided, otherwise `<workspace>/src/components`,
 * or prompts the user with a folder picker when no workspace is open.
 *
 * @param contextUri - Optional URI passed when invoked from the Explorer context menu.
 * @returns Target directory URI, or `undefined` if the user cancels selection.
 */
async function resolveTargetDirectory(
  contextUri?: vscode.Uri,
): Promise<vscode.Uri | undefined> {
  if (contextUri !== undefined) {
    try {
      const stat = await vscode.workspace.fs.stat(contextUri);
      if ((stat.type & vscode.FileType.Directory) !== 0) {
        return contextUri;
      }
      return vscode.Uri.file(path.dirname(contextUri.fsPath));
    } catch {
      return vscode.Uri.file(path.dirname(contextUri.fsPath));
    }
  }

  const folders = vscode.workspace.workspaceFolders;
  if (folders !== undefined && folders.length > 0) {
    const selected =
      folders.length === 1
        ? folders[0]
        : await vscode.window.showWorkspaceFolderPick({
            placeHolder: 'Pilih workspace untuk membuat komponen .grum',
          });
    if (selected === undefined) {
      return undefined;
    }
    return vscode.Uri.joinPath(selected.uri, 'src', 'components');
  }

  const picked = await vscode.window.showOpenDialog({
    canSelectFiles: false,
    canSelectFolders: true,
    canSelectMany: false,
    openLabel: 'Pilih Folder Komponen',
  });
  return picked?.[0];
}

/**
 * Executes the interactive `grumpilan.createComponent` workflow.
 *
 * @param contextUri - Optional Explorer context URI used as target directory.
 */
async function createComponentHandler(contextUri?: vscode.Uri): Promise<void> {
  const input = await vscode.window.showInputBox({
    title: 'Grumpilan: Buat Komponen Baru (.grum)',
    prompt: 'Masukkan nama komponen (PascalCase)',
    placeHolder: 'Contoh: UserCard',
    validateInput: validateComponentName,
  });

  if (input === undefined) {
    return;
  }

  const componentName = input.trim();
  const targetDir = await resolveTargetDirectory(contextUri);
  if (targetDir === undefined) {
    return;
  }

  const targetFile = vscode.Uri.joinPath(targetDir, `${componentName}.grum`);
  if (await uriExists(targetFile)) {
    vscode.window.showErrorMessage(
      `File ${componentName}.grum sudah ada di ${targetDir.fsPath}.`,
    );
    return;
  }

  try {
    await vscode.workspace.fs.createDirectory(targetDir);
    const content = Buffer.from(buildComponentTemplate(componentName), 'utf8');
    await vscode.workspace.fs.writeFile(targetFile, content);

    const document = await vscode.workspace.openTextDocument(targetFile);
    await vscode.window.showTextDocument(document);
    vscode.window.showInformationMessage(
      `Komponen ${componentName}.grum berhasil dibuat.`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    vscode.window.showErrorMessage(
      `Gagal membuat komponen ${componentName}.grum: ${message}`,
    );
  }
}

/**
 * Registers the `grumpilan.createComponent` command with VS Code.
 *
 * @returns Disposable handle for the registered command.
 */
export function registerCreateComponentCommand(): vscode.Disposable {
  return vscode.commands.registerCommand(CREATE_COMPONENT_COMMAND, createComponentHandler);
}
