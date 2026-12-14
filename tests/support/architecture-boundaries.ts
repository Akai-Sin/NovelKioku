import { isBuiltin } from "node:module";
import { posix } from "node:path";
import ts from "typescript";

export interface BoundaryViolation {
  readonly line: number;
  readonly specifier: string;
  readonly rule: string;
}

/** Repository-relative POSIX paths and the configured @/ alias only. */
function localTarget(file: string, specifier: string): string | undefined {
  if (specifier.startsWith("@/")) return posix.normalize("src/" + specifier.slice(2));
  if (specifier === "." || specifier === ".." || specifier.startsWith("./") || specifier.startsWith("../")) {
    return posix.normalize(posix.join(posix.dirname(file), specifier));
  }
  return undefined;
}

function feature(path: string): string | undefined {
  return /^src\/modules\/([^/]+)\//.exec(path)?.[1];
}

function inDirectory(path: string, directory: string): boolean {
  return path === directory || path.startsWith(directory + "/");
}

/** First-stage dependency policy; not a security sandbox or full dependency graph. */
export function boundaryRule(file: string, specifier: string): string | undefined {
  const source = file.replaceAll("\\", "/");
  const target = localTarget(source, specifier);
  const sourceFeature = feature(source);
  const adapter = source === "src/infrastructure/r2/client.ts";
  const db = inDirectory(source, "src/infrastructure/postgres");
  const server = source === "src/infrastructure/server.ts";
  const shared = inDirectory(source, "src/lib") || inDirectory(source, "src/shared");
  if (target === undefined) {
    if (/^postgres(?:\/|$)/.test(specifier) &&
        !["src/infrastructure/postgres/pool.ts", "src/infrastructure/postgres/metadata.ts"].includes(source)) {
      return "Database driver is server-only";
    }
    if (!adapter && /^@(aws-sdk|smithy)\//.test(specifier)) return "R2 dependencies are server infrastructure only";
    if (specifier.startsWith("/") || /^[A-Za-z]:/.test(specifier) || specifier.includes("\\")) {
      return "Use repository-relative imports or the configured @/ alias";
    }
    if ((sourceFeature || shared) && !isBuiltin(specifier)) {
      return "Core and shared modules cannot import external packages without a reviewed policy exception";
    }
    return undefined;
  }
  if (!inDirectory(target, "src")) return "Application source cannot import outside src";
  if (/^src\/infrastructure\/server(?:\.|$)/.test(target)) return "Server entry is isolated";
  if (!inDirectory(source, "src/infrastructure/http") && inDirectory(target, "src/infrastructure/http")) {
    return "HTTP custody is isolated";
  }
  if (source === "src/app/api/account/route.ts" && target === "src/infrastructure/postgres/accounts.ts") return undefined;
  if (source === "src/infrastructure/publication.ts" && ["src/infrastructure/r2/client.ts","src/infrastructure/postgres/stories.ts","src/infrastructure/postgres/envelope.ts"].includes(target)) return undefined;
  if (!server && !db && inDirectory(target, "src/infrastructure/postgres")) return "Database is server-only";
  if (server && /^src\/infrastructure\/postgres\/metadata(?:\.|$)/.test(target)) {
    return "Historical publication adapter is fixture-only";
  }
  if (!server && !adapter && inDirectory(target, "src/infrastructure/r2")) return "R2 is server-only";
  if ((adapter || db) && (target === "src/modules/storage/contracts.ts" ||
      target === "src/modules/storage/revision-validation.ts")) return undefined;
  const targetFeature = feature(target + "/");
  if (targetFeature === "storage" && sourceFeature !== "storage") {
    return "Phase 02 storage prototype must remain isolated from other application modules";
  }
  if (sourceFeature) {
    if (targetFeature && sourceFeature !== targetFeature) {
      return "Cross-feature dependencies require an explicit reviewed public contract";
    }
    if (!targetFeature && !inDirectory(target, "src/lib") && !inDirectory(target, "src/shared")) {
      return "Feature modules cannot depend on presentation or infrastructure";
    }
  }
  if (shared && (inDirectory(target, "src/modules") || inDirectory(target, "src/app") || inDirectory(target, "src/infrastructure"))) {
    return "Shared code cannot depend on feature, presentation or infrastructure layers";
  }
  if (inDirectory(source, "src/infrastructure") && inDirectory(target, "src/app")) {
    return "Infrastructure cannot depend on presentation";
  }
  return undefined;
}

/** Parse TypeScript syntax rather than searching comments or string contents. */
export function inspectSource(file: string, code: string): BoundaryViolation[] {
  const ast = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const violations: BoundaryViolation[] = [];
  function inspect(node: ts.Node, specifier: ts.Node | undefined): void {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    if (!specifier || !ts.isStringLiteralLike(specifier)) {
      violations.push({ line, specifier: "<computed>", rule: "Module imports must use a statically reviewable literal" });
      return;
    }
    const rule = boundaryRule(file, specifier.text);
    if (rule) violations.push({ line, specifier: specifier.text, rule });
  }
  function visit(node: ts.Node): void {
    if (ts.isImportDeclaration(node)) inspect(node, node.moduleSpecifier);
    else if (ts.isExportDeclaration(node) && node.moduleSpecifier) inspect(node, node.moduleSpecifier);
    else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      inspect(node, node.moduleReference.expression);
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      inspect(node, node.argument.literal);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      inspect(node, node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return violations;
}
