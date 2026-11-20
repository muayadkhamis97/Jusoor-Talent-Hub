import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const workspaceRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifactRoot = path.join(workspaceRoot, 'artifacts/jusoor-talent-hub');
const sourceRoot = path.join(artifactRoot, 'src');
const translationFile = path.join(sourceRoot, 'lib/language.tsx');
const translatedProps = new Map([
  ['EmptyState', ['title', 'body']],
  ['PageHead', ['eyebrow']],
  ['ConfirmDelete', ['title', 'confirmLabel', 'busyLabel', 'cancelLabel']],
  ['Field', ['label', 'hint', 'error']],
  ['Members', ['what']],
  ['AuthFrame', ['kicker']],
]);

function listFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) return listFiles(file);
    return /\.(tsx?|jsx?)$/.test(entry.name) ? [file] : [];
  });
}

const allFiles = listFiles(sourceRoot);
const sourceText = new Map(allFiles.map((file) => [file, fs.readFileSync(file, 'utf8')]));
const sourceFiles = new Map(allFiles.map((file) => [
  file,
  ts.createSourceFile(file, sourceText.get(file), ts.ScriptTarget.Latest, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS),
]));
const targetFiles = ['components', 'pages'].flatMap((directory) =>
  listFiles(path.join(sourceRoot, directory)).filter((file) => !file.includes(`${path.sep}ui${path.sep}`)),
);
const program = ts.createProgram(allFiles, { allowJs: true, jsx: ts.JsxEmit.Preserve, target: ts.ScriptTarget.Latest });
const checker = program.getTypeChecker();

function textValue(node) {
  return ts.isStringLiteralLike(node) || ts.isNoSubstitutionTemplateLiteral(node) ? node.text : null;
}

function findMapCall(parameter) {
  let callback = parameter;
  while (callback && !ts.isArrowFunction(callback) && !ts.isFunctionExpression(callback)) callback = callback.parent;
  const call = callback?.parent;
  if (!call || !ts.isCallExpression(call) || !ts.isPropertyAccessExpression(call.expression)) return null;
  if (!['map', 'flatMap'].includes(call.expression.name.text)) return null;
  return call.expression.expression;
}

function selectedTupleIndex(declaration) {
  const bindingElement = ts.isBindingElement(declaration) ? declaration : null;
  if (!bindingElement || !ts.isArrayBindingPattern(bindingElement.parent)) return null;
  const index = bindingElement.parent.elements.indexOf(bindingElement);
  return index < 0 ? null : index;
}

function actualDeclaration(symbol) {
  if (!symbol) return null;
  const resolved = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
  return resolved.valueDeclaration ?? resolved.declarations?.[0] ?? null;
}

function collectFromMap(receiver, { tupleIndex = null, property = null } = {}, seen = new Set()) {
  if (!receiver || seen.has(receiver)) return [];
  const nextSeen = new Set(seen);
  nextSeen.add(receiver);
  if (ts.isParenthesizedExpression(receiver) || ts.isAsExpression(receiver) || ts.isSatisfiesExpression(receiver)) {
    return collectFromMap(receiver.expression, { tupleIndex, property }, nextSeen);
  }
  if (ts.isIdentifier(receiver)) {
    const declaration = actualDeclaration(checker.getSymbolAtLocation(receiver));
    if (declaration?.initializer) return collectFromMap(declaration.initializer, { tupleIndex, property }, nextSeen);
    return [];
  }
  if (!ts.isArrayLiteralExpression(receiver)) return collectStatic(receiver, property, nextSeen);
  return receiver.elements.flatMap((element) => {
    if (ts.isSpreadElement(element)) return collectFromMap(element.expression, { tupleIndex, property }, nextSeen);
    if (tupleIndex !== null && ts.isArrayLiteralExpression(element)) {
      const selected = element.elements[tupleIndex];
      return selected ? collectStatic(selected, null, nextSeen) : [];
    }
    if (property) return collectStatic(element, property, nextSeen);
    return collectStatic(element, null, nextSeen);
  });
}

function collectStatic(node, selector = null, seen = new Set()) {
  if (!node || seen.has(node)) return [];
  const nextSeen = new Set(seen);
  nextSeen.add(node);
  const text = textValue(node);
  if (text !== null) return [text];
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return collectStatic(node.expression, selector, nextSeen);
  }
  if (ts.isConditionalExpression(node)) {
    return [
      ...collectStatic(node.whenTrue, selector, nextSeen),
      ...collectStatic(node.whenFalse, selector, nextSeen),
    ];
  }
  if (ts.isArrayLiteralExpression(node)) {
    return node.elements.flatMap((element) => {
      if (ts.isSpreadElement(element)) return collectStatic(element.expression, selector, nextSeen);
      return collectStatic(element, selector, nextSeen);
    });
  }
  if (ts.isObjectLiteralExpression(node)) {
    return node.properties.flatMap((property) => {
      if (!ts.isPropertyAssignment(property)) return [];
      const name = ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name) ? property.name.text : null;
      if (selector && selector !== name) return [];
      return collectStatic(property.initializer, null, nextSeen);
    });
  }
  if (ts.isIdentifier(node)) {
    const declaration = actualDeclaration(checker.getSymbolAtLocation(node));
    if (!declaration) return [];
    if (ts.isParameter(declaration) || ts.isBindingElement(declaration)) {
      const receiver = findMapCall(declaration);
      if (!receiver) return [];
      return collectFromMap(receiver, {
        tupleIndex: selectedTupleIndex(declaration),
        property: selector,
      }, nextSeen);
    }
    return declaration.initializer ? collectStatic(declaration.initializer, selector, nextSeen) : [];
  }
  if (ts.isPropertyAccessExpression(node)) {
    return collectStatic(node.expression, node.name.text, nextSeen);
  }
  if (ts.isElementAccessExpression(node)) {
    return collectStatic(node.expression, null, nextSeen);
  }
  return [];
}

function collectArgument(node) {
  const text = textValue(node);
  if (text !== null) return [text];
  if (ts.isConditionalExpression(node)) {
    return [...collectArgument(node.whenTrue), ...collectArgument(node.whenFalse)];
  }
  return collectStatic(node);
}

const candidates = new Map();
function addCandidate(key, file) {
  if (!key.trim()) return;
  const locations = candidates.get(key) ?? new Set();
  locations.add(path.relative(artifactRoot, file));
  candidates.set(key, locations);
}

for (const file of targetFiles) {
  const sourceFile = sourceFiles.get(file);
  const visit = (node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't' && node.arguments[0]) {
      for (const key of collectArgument(node.arguments[0])) addCandidate(key, file);
    }
    if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
      const name = node.tagName.getText(sourceFile).split('.').at(-1);
      const properties = translatedProps.get(name) ?? [];
      for (const attribute of node.attributes.properties) {
        if (!ts.isJsxAttribute(attribute) || !properties.includes(attribute.name.getText(sourceFile)) || !attribute.initializer) continue;
        if (ts.isStringLiteral(attribute.initializer)) addCandidate(attribute.initializer.text, file);
        else if (ts.isJsxExpression(attribute.initializer) && attribute.initializer.expression) {
          for (const key of collectArgument(attribute.initializer.expression)) addCandidate(key, file);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

const dictionary = new Map();
const translationSource = sourceFiles.get(translationFile);
const readDictionary = (node) => {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text === 'ARABIC' && node.initializer && ts.isObjectLiteralExpression(node.initializer)) {
    for (const property of node.initializer.properties) {
      if (!ts.isPropertyAssignment(property) || !property.initializer) continue;
      const key = textValue(property.name);
      if (key !== null) dictionary.set(key, textValue(property.initializer) ?? '');
    }
  }
  ts.forEachChild(node, readDictionary);
};
readDictionary(translationSource);

const missing = [...candidates.keys()]
  .filter((key) => !dictionary.get(key)?.trim())
  .sort((a, b) => a.localeCompare(b));

if (missing.length) {
  console.error(`Missing Arabic translations for ${missing.length} UI key(s):`);
  for (const key of missing) {
    console.error(`- ${key} (${[...candidates.get(key)].join(', ')})`);
  }
  process.exitCode = 1;
} else {
  console.log(`Arabic translation check passed: ${candidates.size} UI keys found across ${targetFiles.length} shared component and page files.`);
}
