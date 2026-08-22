import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = process.cwd();
const localizationPath = path.join(root, "src", "localization.tsx");
const localizationSource = fs.readFileSync(localizationPath, "utf8");
const localizationFile = ts.createSourceFile(localizationPath, localizationSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const englishValues = new Set();

function collectEnglish(node) {
  if (
    ts.isVariableDeclaration(node)
    && ts.isIdentifier(node.name)
    && node.name.text === "en"
    && node.initializer
  ) {
    let initializer = node.initializer;
    if (ts.isAsExpression(initializer)) initializer = initializer.expression;
    if (ts.isObjectLiteralExpression(initializer)) {
      for (const property of initializer.properties) {
        if (ts.isPropertyAssignment(property) && ts.isStringLiteralLike(property.initializer)) {
          englishValues.add(property.initializer.text.replace(/\s+/g, " ").trim());
        }
      }
    }
  }
  ts.forEachChild(node, collectEnglish);
}
collectEnglish(localizationFile);

const files = [
  "App.tsx",
  "src/screen-viewer.tsx",
  "src/status-notifications.ts",
  "src/local-authentication.ts",
  "src/bridge-client.ts",
  "src/local-discovery.ts",
  "src/transfer-client.ts",
  "src/wake-on-lan.ts",
  "src/use-push-to-talk.ts",
  "src/use-pc-push-to-talk.ts",
];
const visible = new Map();
const intentionalNames = new Set(["GELA"]);
const localizedAttributes = new Set(["accessibilityLabel", "accessibilityHint", "label", "placeholder", "text", "title"]);

function record(value, file, line) {
  const normalized = value.replace(/\s+/g, " ").trim();
  if (intentionalNames.has(normalized)) return;
  if (!/[A-Za-z]{2}/.test(normalized)) return;
  if (/^(https?:|Bearer |Content-Type|GELA_|[a-z_]+$)/.test(normalized)) return;
  if (!visible.has(normalized)) visible.set(normalized, `${file}:${line}`);
}

for (const relative of files) {
  const absolute = path.join(root, relative);
  const source = fs.readFileSync(absolute, "utf8");
  const sourceFile = ts.createSourceFile(absolute, source, ts.ScriptTarget.Latest, true, relative.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lineOf = (node) => sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;

  function visit(node) {
    if (ts.isJsxText(node)) record(node.text, relative, lineOf(node));
    if (ts.isJsxAttribute(node) && localizedAttributes.has(node.name.text)) {
      if (node.initializer && ts.isStringLiteral(node.initializer)) record(node.initializer.text, relative, lineOf(node));
    }
    if (ts.isStringLiteralLike(node)) {
      const parent = node.parent;
      if (ts.isConditionalExpression(parent) && parent.parent && ts.isJsxExpression(parent.parent)) {
        record(node.text, relative, lineOf(node));
      }
      if (ts.isCallExpression(parent)) {
        const call = parent.expression.getText(sourceFile);
        if (call.endsWith("Alert.alert") || call === "presentStatusNotification" || call === "setError" || call === "Error") {
          record(node.text, relative, lineOf(node));
        }
      }
      if (ts.isNewExpression(parent) && parent.expression.getText(sourceFile) === "Error") {
        record(node.text, relative, lineOf(node));
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(sourceFile);
}

const missing = [...visible.entries()].filter(([value]) => !englishValues.has(value));
if (missing.length) {
  console.error("Missing English/Georgian catalogue entries:");
  for (const [value, location] of missing) console.error(`- ${location}: ${JSON.stringify(value)}`);
  process.exit(1);
}

const nativeChecks = [
  ["android/app/src/main/AndroidManifest.xml", 'android:localeConfig="@xml/locales_config"'],
  ["android/app/src/main/AndroidManifest.xml", "|locale|layoutDirection"],
  ["android/app/src/main/res/xml/locales_config.xml", '<locale android:name="en"/>'],
  ["android/app/src/main/res/xml/locales_config.xml", '<locale android:name="ka"/>'],
  ["android/app/build.gradle", 'resourceConfigurations += ["b+en", "b+ka"]'],
];
for (const [relative, expected] of nativeChecks) {
  const content = fs.readFileSync(path.join(root, relative), "utf8");
  if (!content.includes(expected)) {
    console.error(`Native localization configuration is missing ${JSON.stringify(expected)} in ${relative}.`);
    process.exit(1);
  }
}

console.log(`Localization catalogue covers ${visible.size} audited user-facing English phrases in ${files.length} files; Android EN/KA native configuration is synchronized.`);
