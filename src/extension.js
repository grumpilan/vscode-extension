const createHoverProvider = require("./hoverProvider");

/**
 * Entry point when the extension is activated.
 *
 * @param {import('vscode').ExtensionContext} context
 */
function activate(context) {
  const hoverProvider = createHoverProvider({
    languages: [
    "javascript"
],
  });

  context.subscriptions.push(hoverProvider);

  console.log("Grumpilan is active.");
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
};
