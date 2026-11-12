import ts from 'typescript';

export interface Violation { file: string; line: number; rule: string; detail: string }
const banned = new Set(['globalThis', 'window', 'self', 'document', 'process', 'fetch', 'WebSocket', 'XMLHttpRequest', 'eval', 'Function', 'require', 'Date', 'performance', 'crypto', 'worldState', 'groundTruth', 'oracle', 'foodPosition']);
const allowedImports = new Set(['./ledger.ts', './metabolism.ts', './chemistry.ts', './adapter.ts', '../core/math.ts']);

/** A bounded lint gate, not an adversarial sandbox or proof of originality. */
export function scanCreatureSource(text: string, file = 'creature.ts'): Violation[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const issues: Violation[] = [];
  function flag(node: ts.Node, rule: string, detail: string): void {
    issues.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, rule, detail });
  }
  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node) && banned.has(node.text)) flag(node, 'boundary', `Unavailable capability or oracle symbol: ${node.text}`);
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && !allowedImports.has(node.moduleSpecifier.text)) flag(node, 'import', `Unapproved physiology dependency: ${node.moduleSpecifier.text}`);
    if (ts.isExportDeclaration(node) && node.moduleSpecifier) flag(node, 'export', 'Creature modules may not re-export external capabilities');
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) flag(node, 'import', 'Dynamic imports are not allowed in physiology');
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === 'Math' && node.name.text === 'random') flag(node, 'random', 'Use addressed Philox outside physiology');
    if (ts.isElementAccessExpression(node) && node.expression.getText(source) === 'Math') flag(node, 'random', 'Computed Math access is not allowed');
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer?.getText(source) === 'Math') flag(node, 'random', 'Destructured Math capabilities are not allowed');
    if (ts.isPropertyAssignment(node) && /seed/i.test(node.name.getText(source)) && ts.isNumericLiteral(node.initializer) && Number(node.initializer.text) >= 5000) flag(node, 'seed', 'Held-out seed in creature configuration');
    if (ts.isVariableDeclaration(node) && /seed/i.test(node.name.getText(source)) && node.initializer && ts.isNumericLiteral(node.initializer) && Number(node.initializer.text) >= 5000) flag(node, 'seed', 'Held-out seed literal in creature code');
    if (ts.isBinaryExpression(node) && /seed/i.test(node.left.getText(source)) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isNumericLiteral(node.right) && Number(node.right.text) >= 5000) flag(node, 'seed', 'Held-out seed assignment in creature code');
    ts.forEachChild(node, visit);
  }
  visit(source);
  return issues;
}
