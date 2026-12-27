import * as vscode from 'vscode';
import { registerCreateComponentCommand } from './commands/create-component';
import {
  COMPLETION_TRIGGER_CHARACTERS,
  GrumCompletionProvider,
} from './providers/completion-provider';
import { GrumDiagnosticsController } from './providers/diagnostics-provider';
import { GrumHoverProvider } from './providers/hover-provider';

/**
 * Document selector targeting `.grum` components (saved or untitled) as well
 * as Universal Reactivity modules (`.grum.js` and `.grum.ts`).
 */
const GRUM_DOCUMENT_SELECTOR: vscode.DocumentSelector = [
  { language: 'grum', scheme: 'file' },
  { language: 'grum', scheme: 'untitled' },
  { language: 'javascript', pattern: '**/*.grum.js' },
  { language: 'typescript', pattern: '**/*.grum.ts' },
];

/**
 * Activates the Grumpilan VS Code extension by registering IntelliSense
 * providers, real-time diagnostics, and productivity commands.
 *
 * @param context - Extension lifecycle context owning registered disposables.
 */
export function activate(context: vscode.ExtensionContext): void {
  const completionProvider = vscode.languages.registerCompletionItemProvider(
    GRUM_DOCUMENT_SELECTOR,
    new GrumCompletionProvider(),
    ...COMPLETION_TRIGGER_CHARACTERS,
  );

  const hoverProvider = vscode.languages.registerHoverProvider(
    GRUM_DOCUMENT_SELECTOR,
    new GrumHoverProvider(),
  );

  const diagnosticsController = new GrumDiagnosticsController();
  const createComponentCommand = registerCreateComponentCommand();

  context.subscriptions.push(
    completionProvider,
    hoverProvider,
    diagnosticsController,
    createComponentCommand,
  );
}

/**
 * Deactivates the Grumpilan extension. All registered listeners, timers, and
 * collections are cleaned up automatically through `context.subscriptions`.
 */
export function deactivate(): void {}
