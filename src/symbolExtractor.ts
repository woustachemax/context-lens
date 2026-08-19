import * as parser from '@babel/parser';
import traverse from '@babel/traverse';

const traverseFn = (traverse as unknown as { default?: typeof traverse }).default ?? traverse;

const JS_EXTENSIONS = new Set(['ts', 'js', 'tsx', 'jsx', 'mjs', 'cjs']);

export interface CodeSymbol {
  content: string;
  name?: string;
  lineStart?: number;
  lineEnd?: number;
}

export function extractSymbols(code: string, filePath: string): CodeSymbol[] {
  const ext = filePath.split('.').pop()?.toLowerCase();
  if (!ext || !JS_EXTENSIONS.has(ext)) return [];

  try {
    return extractJsSymbols(code);
  } catch {
    return [];
  }
}

function extractJsSymbols(code: string): CodeSymbol[] {
  const symbols: CodeSymbol[] = [];

  const ast = parser.parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx'],
    errorRecovery: true,
  });

  traverseFn(ast, {
    FunctionDeclaration(path) {
      const node = path.node;
      if (node.start === null || node.end === null) return;
      symbols.push({
        content: code.slice(node.start, node.end),
        name: node.id?.name,
        lineStart: node.loc?.start.line,
        lineEnd: node.loc?.end.line,
      });
    },
    ClassDeclaration(path) {
      const node = path.node;
      if (node.start === null || node.end === null) return;
      symbols.push({
        content: code.slice(node.start, node.end),
        name: node.id?.name,
        lineStart: node.loc?.start.line,
        lineEnd: node.loc?.end.line,
      });
    },
    ArrowFunctionExpression(path) {
      const node = path.node;
      if (path.parent.type !== 'VariableDeclarator' || node.start === null || node.end === null) return;
      const declarator = path.parent;
      const name = declarator.id.type === 'Identifier' ? declarator.id.name : undefined;
      symbols.push({
        content: code.slice(node.start, node.end),
        name,
        lineStart: node.loc?.start.line,
        lineEnd: node.loc?.end.line,
      });
    },
  });

  return symbols;
}
