// Playwright MCP で「初めての人と同じ画面」を見るための指定。手元のサーバー（localhost）だけに効く。
// このゲームは自動操作のブラウザ（navigator.webdriver）だと、自動射撃・初回案内なしなどに変わる（AGENTS.md）。
if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) {
  Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false, configurable: true });
}
