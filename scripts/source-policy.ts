import ts from 'typescript';

export interface Violation { file: string; line: number; rule: string; detail: string }

const banned = new Set([
  'globalThis', 'window', 'self', 'document', 'process', 'fetch', 'WebSocket',
  'XMLHttpRequest', 'eval', 'Function', 'require', 'Date', 'performance', 'crypto',
  'SharedArrayBuffer', 'Atomics', 'worldState', 'groundTruth', 'oracle', 'foodPosition',
  'seedRegistry', 'SeedRegistry',
]);

const exactMath = new Set([
  'abs', 'min', 'max', 'floor', 'ceil', 'trunc', 'round', 'fround', 'f16round',
  'imul', 'clz32', 'sign', 'sqrt',
  'PI', 'E', 'LN2', 'LN10', 'LOG2E', 'LOG10E', 'SQRT2', 'SQRT1_2',
]);

const approvedImportPattern = /^(\.\/(?!seed-registry\.ts$|shared-telemetry\.ts$)[a-z0-9-]+\.ts|\.\.\/(core\/(math|philox|quantum|quantum-operations|scheduler|arena|sha256)\.ts|(biology|connectome|softbody|sensorium|substrates|neural|memory|executive|wse|selfhood|ontogeny|ecology)\/[a-z0-9-]+\.ts))$/;

/** A bounded lint gate enforcing deterministic math, import boundaries, and oracle/seed isolation. */
export function scanCreatureSource(text: string, file = 'creature.ts'): Violation[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const issues: Violation[] = [];
  function flag(node: ts.Node, rule: string, detail: string): void {
    issues.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, rule, detail });
  }
  function visit(node: ts.Node): void {
    if (ts.isIdentifier(node) && banned.has(node.text)) {
      flag(node, 'boundary', `Unavailable capability or oracle symbol: ${node.text}`);
    }
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier) && !approvedImportPattern.test(node.moduleSpecifier.text)) {
      flag(node, 'import', `Unapproved creature dependency: ${node.moduleSpecifier.text}`);
    }
    if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier) && !approvedImportPattern.test(node.moduleSpecifier.text)) {
      flag(node, 'export', 'Creature modules may not re-export external capabilities');
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      flag(node, 'import', 'Dynamic imports are not allowed in creature modules');
    }
    if (ts.isPropertyAccessExpression(node) && node.expression.getText(source) === 'Math') {
      const prop = node.name.text;
      if (prop === 'random') flag(node, 'random', 'Use addressed Philox instead of Math.random');
      else if (!exactMath.has(prop)) flag(node, 'math', `Host libm Math.${prop} is forbidden; use deterministic src/core/math.ts`);
    }
    if (ts.isElementAccessExpression(node) && node.expression.getText(source) === 'Math') {
      flag(node, 'random', 'Computed Math access is not allowed');
    }
    if (ts.isVariableDeclaration(node) && ts.isObjectBindingPattern(node.name) && node.initializer?.getText(source) === 'Math') {
      flag(node, 'random', 'Destructured Math capabilities are not allowed');
    }
    if (ts.isBinaryExpression(node) && (
      node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskToken ||
      node.operatorToken.kind === ts.SyntaxKind.AsteriskAsteriskEqualsToken
    )) {
      flag(node, 'math', 'Exponentiation operator ** invokes host pow; use multiplication, bit shifts, pow2Det, or expDet/logDet');
    }
    if (ts.isPropertyAssignment(node) && /seed/i.test(node.name.getText(source)) && ts.isNumericLiteral(node.initializer) && Number(node.initializer.text) >= 5000) {
      flag(node, 'seed', 'Held-out seed in creature configuration');
    }
    if (ts.isVariableDeclaration(node) && /seed/i.test(node.name.getText(source)) && node.initializer && ts.isNumericLiteral(node.initializer) && Number(node.initializer.text) >= 5000) {
      flag(node, 'seed', 'Held-out seed literal in creature code');
    }
    if (ts.isBinaryExpression(node) && /seed/i.test(node.left.getText(source)) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isNumericLiteral(node.right) && Number(node.right.text) >= 5000) {
      flag(node, 'seed', 'Held-out seed assignment in creature code');
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return issues;
}
