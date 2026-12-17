import path from 'node:path';

import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const projectRoot = import.meta.dirname;
const srcDir = path.join(projectRoot, 'src');
const engineDir = path.join(srcDir, 'engine');

/** @param {string} target @param {string} dir */
const isInside = (target, dir) =>
  target === dir || target.startsWith(dir + path.sep);

const engineFiles = 'src/engine/**/*.{ts,tsx,mts,cts}';
const engineTestFiles = 'src/engine/**/*.test.ts';

const enginePackages = ['immer', 'zod'];
const engineTestForbiddenPackagesAndScopes = [
  'react',
  'react-dom',
  '@mui',
  '@emotion',
  'zustand',
  'idb-keyval',
  'i18next',
  'react-i18next',
];

/** @param {readonly string[]} names @param {string} specifier */
const isListedPackage = (names, specifier) =>
  names.some((name) => specifier === name || specifier.startsWith(`${name}/`));

/** @param {import('estree').Node} node */
const staticSpecifier = (node) => {
  if (node.type === 'Literal') {
    return typeof node.value === 'string' ? node.value : undefined;
  }
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) {
    return node.quasis[0]?.value.cooked ?? undefined;
  }
  return undefined;
};

const importSource =
  ':matches(ImportDeclaration, ExportAllDeclaration, ExportNamedDeclaration, ImportExpression, TSImportType) > .source';

/** @type {import('eslint').JSRuleDefinition<{ RuleOptions: [{ allowOutsideSrc?: boolean, packages: { allow: string[] } | { deny: string[] } }] }>} */
const noImportOutsideEngine = {
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow engine imports of packages outside its package list and of paths outside src/engine',
    },
    messages: {
      packageNotAllowed:
        "Engine code imports only {{packages}} and their subpaths, not '{{source}}'.",
      packageForbidden:
        "Engine tests import nothing from {{packages}}, so not '{{source}}'.",
      outsideEngine:
        "The engine is pure TypeScript: '{{source}}' resolves outside src/engine.",
    },
    schema: {
      type: 'array',
      minItems: 1,
      maxItems: 1,
      items: [
        {
          type: 'object',
          properties: {
            allowOutsideSrc: { type: 'boolean' },
            packages: {
              oneOf: ['allow', 'deny'].map((list) => ({
                type: 'object',
                properties: {
                  [list]: { type: 'array', items: { type: 'string' } },
                },
                required: [list],
                additionalProperties: false,
              })),
            },
          },
          required: ['packages'],
          additionalProperties: false,
        },
      ],
    },
  },
  create(context) {
    const [{ allowOutsideSrc = false, packages }] = context.options;
    /** @param {string} specifier */
    const resolveInProject = (specifier) => {
      if (specifier.startsWith('.')) {
        return path.resolve(path.dirname(context.filename), specifier);
      }
      if (specifier.startsWith('/')) {
        return path.join(projectRoot, specifier);
      }
      return undefined;
    };
    /** @param {string} target */
    const reachesOutsideEngine = (target) =>
      !isInside(target, engineDir) &&
      (!allowOutsideSrc || isInside(target, srcDir));
    /** @param {import('estree').Node} node @param {string} specifier */
    const checkPackage = (node, specifier) => {
      if ('allow' in packages) {
        if (!isListedPackage(packages.allow, specifier)) {
          context.report({
            node,
            messageId: 'packageNotAllowed',
            data: { source: specifier, packages: packages.allow.join(', ') },
          });
        }
      } else if (isListedPackage(packages.deny, specifier)) {
        context.report({
          node,
          messageId: 'packageForbidden',
          data: { source: specifier, packages: packages.deny.join(', ') },
        });
      }
    };
    return {
      /** @param {import('estree').Node} source */
      [importSource]: (source) => {
        const specifier = staticSpecifier(source);
        if (specifier === undefined) {
          return;
        }
        const target = resolveInProject(specifier);
        if (target === undefined) {
          checkPackage(source, specifier);
        } else if (reachesOutsideEngine(target)) {
          context.report({
            node: source,
            messageId: 'outsideEngine',
            data: { source: specifier },
          });
        }
      },
    };
  },
};

const globalObject = '/^(globalThis|window|self)$/';
const dateCallee = `:matches([callee.name='Date'], [callee.property.name='Date'][callee.object.name=${globalObject}])`;
const randomMessage =
  'The engine is deterministic: draw from the seeded RNG in src/engine/rng.ts.';
const clockMessage = 'The engine is deterministic: take the time as an input.';

export default defineConfig([
  globalIgnores(['dist', 'reports', 'coverage', '.stryker-tmp']),
  {
    files: ['**/*.{js,ts,tsx,mts,cts}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.strictTypeChecked,
      tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['*.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/main.tsx', 'src/ui/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
  },
  {
    files: [engineFiles],
    plugins: {
      engine: { rules: { 'no-import-outside-engine': noImportOutsideEngine } },
    },
  },
  {
    files: [engineTestFiles],
    rules: {
      'engine/no-import-outside-engine': [
        'error',
        {
          allowOutsideSrc: true,
          packages: { deny: engineTestForbiddenPackagesAndScopes },
        },
      ],
    },
  },
  {
    files: [engineFiles],
    ignores: [engineTestFiles],
    rules: {
      'engine/no-import-outside-engine': [
        'error',
        { packages: { allow: enginePackages } },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'TSAsExpression',
          message:
            'Stryker gives an `as` expression, `as const` included, zero mutants (stryker-js #6208): use a type annotation, `satisfies` or a type guard.',
        },
        {
          selector: `MemberExpression[property.name='random'][object.property.name='Math'][object.object.name=${globalObject}]`,
          message: randomMessage,
        },
        {
          selector: `MemberExpression[property.name='now'][object.property.name='Date'][object.object.name=${globalObject}]`,
          message: clockMessage,
        },
        {
          selector: `NewExpression[arguments.length=0]${dateCallee}`,
          message: clockMessage,
        },
        { selector: `CallExpression${dateCallee}`, message: clockMessage },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: randomMessage },
        { object: 'Date', property: 'now', message: clockMessage },
      ],
      '@typescript-eslint/triple-slash-reference': [
        'error',
        { lib: 'never', path: 'never', types: 'never' },
      ],
    },
  },
]);
