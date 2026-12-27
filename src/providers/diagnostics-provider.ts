import * as vscode from 'vscode';
import { isUniversalReactivityDocument } from '../utils/document-region';
import {
  analyzeGrumDocument,
  type AnalyzeGrumOptions,
  type GrumDiagnostic,
  type GrumDiagnosticCode,
  type GrumDiagnosticSeverity,
} from '../utils/grum-analyzer';

export { analyzeGrumDocument };
export type { AnalyzeGrumOptions, GrumDiagnostic, GrumDiagnosticCode, GrumDiagnosticSeverity };

/**
 * Delay in milliseconds applied to change-event diagnostics updates.
 */
export const DIAGNOSTICS_DEBOUNCE_MS = 250;

/**
 * Name of the VS Code `DiagnosticCollection` owned by Grumpilan.
 */
export const DIAGNOSTICS_COLLECTION_NAME = 'grumpilan';

/**
 * Checks whether a VS Code document should be analyzed by Grumpilan diagnostics.
 *
 * @param document - Document to evaluate.
 * @returns `true` for `.grum`, `.grum.js`, and `.grum.ts` documents.
 */
function isGrumAnalyzableDocument(document: vscode.TextDocument): boolean {
  return (
    document.languageId === 'grum' ||
    isUniversalReactivityDocument(document.languageId, document.fileName)
  );
}

/**
 * Converts a pure-TypeScript `GrumDiagnostic` into a VS Code diagnostic object.
 *
 * @param document - Document used to convert UTF-16 offsets into `vscode.Range`.
 * @param item - Pure-TypeScript diagnostic produced by `analyzeGrumDocument`.
 * @returns Configured `vscode.Diagnostic`.
 */
function toVscodeDiagnostic(
  document: vscode.TextDocument,
  item: GrumDiagnostic,
): vscode.Diagnostic {
  const range = new vscode.Range(
    document.positionAt(item.start),
    document.positionAt(item.end),
  );
  const severity =
    item.severity === 'error'
      ? vscode.DiagnosticSeverity.Error
      : vscode.DiagnosticSeverity.Warning;

  const diagnostic = new vscode.Diagnostic(range, item.message, severity);
  diagnostic.source = DIAGNOSTICS_COLLECTION_NAME;
  diagnostic.code = item.code;
  return diagnostic;
}

/**
 * Connects `analyzeGrumDocument` to a VS Code `DiagnosticCollection` with a
 * 250ms debounce on text edits and proper cleanup on close/dispose.
 */
export class GrumDiagnosticsController implements vscode.Disposable {
  private readonly collection: vscode.DiagnosticCollection;
  private readonly timers: Map<string, ReturnType<typeof setTimeout>> = new Map();
  private readonly subscriptions: vscode.Disposable[] = [];

  /**
   * Creates the diagnostic collection, subscribes to document lifecycle events,
   * and immediately analyzes already-open Grumpilan documents.
   */
  public constructor() {
    this.collection = vscode.languages.createDiagnosticCollection(DIAGNOSTICS_COLLECTION_NAME);

    this.subscriptions.push(
      vscode.workspace.onDidOpenTextDocument((document) => {
        this.refreshNow(document);
      }),
      vscode.workspace.onDidChangeTextDocument((event) => {
        this.scheduleRefresh(event.document);
      }),
      vscode.workspace.onDidSaveTextDocument((document) => {
        this.refreshNow(document);
      }),
      vscode.workspace.onDidCloseTextDocument((document) => {
        const key = document.uri.toString();
        this.clearTimer(key);
        this.collection.delete(document.uri);
      }),
    );

    for (const document of vscode.workspace.textDocuments) {
      this.refreshNow(document);
    }
  }

  /**
   * Runs diagnostics immediately for a document, cancelling any pending debounced
   * update for the same URI.
   *
   * @param document - Document to analyze.
   */
  public refreshNow(document: vscode.TextDocument): void {
    const key = document.uri.toString();
    this.clearTimer(key);

    if (!isGrumAnalyzableDocument(document)) {
      this.collection.delete(document.uri);
      return;
    }

    const isScriptOnly =
      document.languageId !== 'grum' &&
      isUniversalReactivityDocument(document.languageId, document.fileName);
    const findings = analyzeGrumDocument(document.getText(), { isScriptOnly });
    const diagnostics = findings.map((item) => toVscodeDiagnostic(document, item));
    this.collection.set(document.uri, diagnostics);
  }

  /**
   * Schedules diagnostics analysis after `DIAGNOSTICS_DEBOUNCE_MS` milliseconds.
   *
   * @param document - Document that changed.
   */
  private scheduleRefresh(document: vscode.TextDocument): void {
    if (!isGrumAnalyzableDocument(document)) {
      return;
    }

    const key = document.uri.toString();
    this.clearTimer(key);
    const timer = setTimeout(() => {
      this.timers.delete(key);
      this.refreshNow(document);
    }, DIAGNOSTICS_DEBOUNCE_MS);
    this.timers.set(key, timer);
  }

  /**
   * Cancels and removes a pending debounce timer for the given document URI key.
   *
   * @param key - Stringified document URI key.
   */
  private clearTimer(key: string): void {
    const existing = this.timers.get(key);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.timers.delete(key);
    }
  }

  /**
   * Cancels all pending timers and disposes listeners and the diagnostic
   * collection.
   */
  public dispose(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();

    for (const subscription of this.subscriptions) {
      subscription.dispose();
    }
    this.subscriptions.length = 0;

    this.collection.dispose();
  }
}
