import { createRequire } from 'node:module';
import path from 'node:path';
import { MessageChannel, Worker } from 'node:worker_threads';

import type { Linter } from 'eslint';
import { afterAll, describe, expect, it } from 'vitest';

const lintInWorker = `
const { parentPort, workerData } = require('node:worker_threads');
let eslint;
parentPort.on('message', async ({ port, code, filePath }) => {
  try {
    eslint ??= new (require(workerData.eslintPath).ESLint)(workerData.options);
    const results = await eslint.lintText(code, { filePath });
    port.postMessage({ messages: results.flatMap((result) => result.messages) });
  } catch (error) {
    port.postMessage({ error });
  }
});
`;

type LintReply = { messages: Linter.LintMessage[] } | { error: Error };

function startProbeLinter(defaultProject: string, probeFiles: string[]) {
  const worker = new Worker(lintInWorker, {
    eval: true,
    workerData: {
      eslintPath: createRequire(import.meta.url).resolve('eslint'),
      options: {
        cwd: import.meta.dirname,
        overrideConfig: {
          languageOptions: {
            parserOptions: {
              projectService: {
                allowDefaultProject: probeFiles,
                defaultProject,
              },
            },
          },
        },
      },
    },
  });
  const lint = (file: string, code: string) =>
    new Promise<Linter.LintMessage[]>((resolve, reject) => {
      const { port1, port2 } = new MessageChannel();
      port1.once('message', (reply: LintReply) => {
        port1.close();
        if ('error' in reply) {
          reject(reply.error);
        } else {
          resolve(reply.messages);
        }
      });
      worker.postMessage(
        { port: port2, code, filePath: path.join(import.meta.dirname, file) },
        [port2],
      );
    });
  return { probeFiles, lint, stop: () => worker.terminate() };
}

const nonTestEngineProbes = [
  'src/engine/probe.tsx',
  'src/engine/probe.test.tsx',
  'src/engine/probe.mts',
  'src/engine/probe.cts',
];
// typescript-estree builds one project service per thread from the first defaultProject it is given (populateProjectService in its createParseSettings.js), so each default project lints in a worker of its own.
const probeLinters = [
  startProbeLinter('tsconfig.engine.json', [
    'src/engine/probe.ts',
    'src/engine/cards/probe.ts',
    ...nonTestEngineProbes,
  ]),
  startProbeLinter('tsconfig.test.json', ['src/engine/probe.test.ts']),
  startProbeLinter('tsconfig.app.json', ['src/ui/probe.ts']),
];

afterAll(async () => {
  await Promise.all(probeLinters.map((linter) => linter.stop()));
});

async function lintAs(
  file: string,
  code: string,
): Promise<Linter.LintMessage[]> {
  const linter = probeLinters.find((candidate) =>
    candidate.probeFiles.includes(file),
  );
  if (linter === undefined) {
    throw new Error(`${file} is not a probe file`);
  }
  return linter.lint(file, code);
}

function ruleIds(messages: readonly Linter.LintMessage[]): (string | null)[] {
  return messages.map((message) => message.ruleId);
}

describe('lint probes', () => {
  it.each(['src/engine/probe.ts', ...nonTestEngineProbes])(
    'lint the non-test engine probe %s as tsconfig.engine.json compiles it, without the DOM lib',
    async (file) => {
      const messages = await lintAs(
        file,
        'export const now = (): number => performance.now();\n',
      );

      expect(ruleIds(messages)).toContain('@typescript-eslint/no-unsafe-call');
    },
  );

  it('lint the engine test probe as tsconfig.test.json compiles it, with Node types', async () => {
    const messages = await lintAs(
      'src/engine/probe.test.ts',
      'export const mode = process.env.NODE_ENV;\n',
    );

    expect(messages).toEqual([]);
  });
});

describe('engine lint guards', () => {
  it('accept clean engine code', async () => {
    const messages = await lintAs(
      'src/engine/cards/probe.ts',
      [
        "import { produce } from 'immer';",
        '',
        "import { nextFloat, type RngState } from '../rng';",
        '',
        'export const suits = { first: 1, second: 2 } satisfies Record<string, number>;',
        'export const roll = (state: RngState): number => Math.floor(nextFloat(state).value * 6);',
        'export const bump = (base: { count: number }) =>',
        '  produce(base, (draft) => {',
        '    draft.count += 1;',
        '  });',
        '',
      ].join('\n'),
    );

    expect(messages).toEqual([]);
  });

  describe('engine file kinds', () => {
    it.each(nonTestEngineProbes)(
      'accept clean engine code in %s',
      async (file) => {
        const messages = await lintAs(file, 'export const one = 1;\n');

        expect(messages).toEqual([]);
      },
    );

    it.each(
      nonTestEngineProbes.flatMap((file) => [
        [
          file,
          'the triple-slash guard',
          '/// <reference lib="dom" />\n\nexport const one = 1;\n',
          '@typescript-eslint/triple-slash-reference',
        ],
        [
          file,
          'the import guard',
          "import 'vite';\n",
          'engine/no-import-outside-engine',
        ],
        [
          file,
          'the type assertion guard',
          "export const suits = ['red', 'blue'] as const;\n",
          'no-restricted-syntax',
        ],
        [
          file,
          'the nondeterminism guard',
          'export const roll = () => Math.random();\n',
          'no-restricted-properties',
        ],
      ]),
    )(
      'lint %s as non-test engine code under %s',
      async (file, _, code, ruleId) => {
        const messages = await lintAs(file, code);

        expect(ruleIds(messages)).toContain(ruleId);
      },
    );
  });

  describe('type assertions', () => {
    it.each([
      ['an as expression', 'export const size = JSON.parse("1") as number;\n'],
      ['as const', "export const suits = ['red', 'blue'] as const;\n"],
    ])('reject %s with a message naming stryker-js #6208', async (_, code) => {
      const messages = await lintAs('src/engine/probe.ts', code);

      expect(messages).toContainEqual(
        expect.objectContaining({
          ruleId: 'no-restricted-syntax',
          message: expect.stringContaining('stryker-js #6208') as unknown,
        }),
      );
    });

    it('allow as const in an engine test file', async () => {
      const messages = await lintAs(
        'src/engine/probe.test.ts',
        "export const suits = ['red', 'blue'] as const;\n",
      );

      expect(messages).toEqual([]);
    });

    it('do not apply outside src/engine', async () => {
      const messages = await lintAs(
        'src/ui/probe.ts',
        "export const suits = ['red', 'blue'] as const;\n",
      );

      expect(messages).toEqual([]);
    });
  });

  describe('imports', () => {
    const uiStoreStorageAndI18nPackages = [
      'react',
      'react/jsx-runtime',
      'react-dom',
      'react-dom/client',
      '@mui/material',
      '@mui/icons-material/Star',
      '@emotion/react',
      '@emotion/styled',
      'zustand',
      'zustand/middleware',
      'idb-keyval',
      'i18next',
      'react-i18next',
    ];

    it.each(
      ['src/engine/probe.ts', 'src/engine/probe.test.ts'].flatMap((file) =>
        uiStoreStorageAndI18nPackages.map((specifier) => [specifier, file]),
      ),
    )("reject an import of '%s' in %s", async (specifier, file) => {
      const messages = await lintAs(
        file,
        `import * as banned from '${specifier}';\n\nexport const used = banned;\n`,
      );

      expect(ruleIds(messages)).toContain('engine/no-import-outside-engine');
    });

    it.each([
      ['an import type of vite', "import type {} from 'vite';\n"],
      ['an import of vitest', "import 'vitest';\n"],
      [
        'import() of fast-check',
        "export const load = () => import('fast-check');\n",
      ],
    ])(
      'reject %s in engine code, a package outside immer and zod',
      async (_, code) => {
        const messages = await lintAs('src/engine/probe.ts', code);

        expect(ruleIds(messages)).toContain('engine/no-import-outside-engine');
      },
    );

    it.each([
      "import { produce } from 'immer';\n\nexport const used = produce;\n",
      "import { z } from 'zod';\n\nexport const used = z;\n",
      "import 'zod/v4';\n",
    ])('allow the engine packages immer and zod: %s', async (code) => {
      const messages = await lintAs('src/engine/probe.ts', code);

      expect(messages).toEqual([]);
    });

    it.each(['immerx', 'zodiac'])(
      "reject '%s' in engine code, whose name only begins like immer or zod",
      async (specifier) => {
        const messages = await lintAs(
          'src/engine/probe.ts',
          `import '${specifier}';\n`,
        );

        expect(ruleIds(messages)).toContain('engine/no-import-outside-engine');
      },
    );

    it.each(['reactive', 'zustandx', '@muix/core'])(
      "allow '%s' in an engine test file, whose name only begins like a forbidden package or scope",
      async (specifier) => {
        const messages = await lintAs(
          'src/engine/probe.test.ts',
          `import '${specifier}';\n`,
        );

        expect(messages).toEqual([]);
      },
    );

    it('allow an engine test file to import test tooling, such as vitest', async () => {
      const messages = await lintAs(
        'src/engine/probe.test.ts',
        "import { describe } from 'vitest';\n\nexport const used = describe;\n",
      );

      expect(messages).toEqual([]);
    });

    it.each([
      [
        'engine code',
        'src/engine/probe.ts',
        "import 'vite';\n",
        "Engine code imports only immer, zod and their subpaths, not 'vite'.",
      ],
      [
        'an engine test file',
        'src/engine/probe.test.ts',
        "import '@mui/material';\n",
        "Engine tests import nothing from react, react-dom, @mui, @emotion, zustand, idb-keyval, i18next, react-i18next, so not '@mui/material'.",
      ],
    ])(
      'name the package list in %s',
      async (_, file, code, expectedMessage) => {
        const messages = await lintAs(file, code);

        expect(messages).toContainEqual(
          expect.objectContaining({
            ruleId: 'engine/no-import-outside-engine',
            message: expectedMessage,
          }),
        );
      },
    );

    it.each([
      [
        'a static import of a package',
        "import { useState } from 'react';\n\nexport const used = useState;\n",
      ],
      [
        'an import type of a package',
        "import type { ReactNode } from 'react';\n\nexport type Used = ReactNode;\n",
      ],
      ['an export from a package', "export { useState } from 'react';\n"],
      ['an export * from a package', "export * from 'react';\n"],
      ['import() of a package', "export const load = () => import('react');\n"],
      [
        'import() of a scoped package',
        "export const load = () => import('@mui/material');\n",
      ],
      [
        'import() of a package as a template literal',
        'export const load = () => import(`react`);\n',
      ],
      [
        'a type-level import() of a package',
        "export type Node = import('react').ReactNode;\n",
      ],
      [
        'a static import from src/ outside the engine',
        "import { App } from '../ui/App';\n\nexport const used = App;\n",
      ],
      [
        'an import type from src/ outside the engine',
        "import type { App } from '../ui/App';\n\nexport type Used = typeof App;\n",
      ],
      [
        'an export from src/ outside the engine',
        "export { App } from '../ui/App';\n",
      ],
      [
        'an export * from src/ outside the engine',
        "export * from '../ui/App';\n",
      ],
      [
        'import() from src/ outside the engine',
        "export const load = () => import('../ui/App');\n",
      ],
      [
        'import() from src/ outside the engine as a template literal',
        'export const load = () => import(`../ui/App`);\n',
      ],
      [
        'a type-level import() from src/ outside the engine',
        "export type Theme = typeof import('../ui/theme').theme;\n",
      ],
      [
        'a root-relative import from src/ outside the engine',
        "import '/src/ui/App';\n",
      ],
      [
        'a root-relative type-level import() from src/ outside the engine',
        "export type T = typeof import('/src/ui/theme');\n",
      ],
    ])('reject %s', async (_, code) => {
      const messages = await lintAs('src/engine/probe.ts', code);

      expect(ruleIds(messages)).toContain('engine/no-import-outside-engine');
    });

    it.each([
      ['src/engine/probe.ts', "import '../main';"],
      ['src/engine/probe.ts', "import '..';"],
      ['src/engine/probe.ts', "import { theme } from '../ui/theme';"],
      ['src/engine/cards/probe.ts', "import { App } from '../../ui/App';"],
      ['src/engine/probe.ts', "import '../../node_modules/react/index.js';"],
      ['src/engine/probe.ts', "import '/node_modules/react/index.js';"],
      ['src/engine/probe.ts', "import '../../package.json';"],
    ])('reject %s reaching outside src/engine: %s', async (file, code) => {
      const messages = await lintAs(file, `${code}\n`);

      expect(ruleIds(messages)).toContain('engine/no-import-outside-engine');
    });

    it('allow an engine test file to import a path outside src, such as the project root', async () => {
      const messages = await lintAs(
        'src/engine/probe.test.ts',
        "import '../../package.json';\n",
      );

      expect(messages).toEqual([]);
    });

    it('apply in engine test files too', async () => {
      const messages = await lintAs(
        'src/engine/probe.test.ts',
        "import { App } from '../ui/App';\nimport { useState } from 'react';\n\nexport const used = [App, useState];\n",
      );

      expect(
        messages.filter(
          (message) => message.ruleId === 'engine/no-import-outside-engine',
        ),
      ).toHaveLength(2);
    });

    it('allow a nested engine file to import from the engine root', async () => {
      const messages = await lintAs(
        'src/engine/cards/probe.ts',
        "import { nextFloat } from '../rng';\n\nexport const used = nextFloat;\n",
      );

      expect(messages).toEqual([]);
    });

    it.each([
      ['a string', "export const load = () => import('../rng');\n"],
      ['a template literal', 'export const load = () => import(`../rng`);\n'],
    ])('allow import() inside src/engine with %s', async (_, code) => {
      const messages = await lintAs('src/engine/cards/probe.ts', code);

      expect(messages).toEqual([]);
    });

    it('allow a root-relative import inside src/engine', async () => {
      const messages = await lintAs(
        'src/engine/cards/probe.ts',
        "import '/src/engine/rng';\n",
      );

      expect(messages).toEqual([]);
    });
  });

  describe('triple-slash directives', () => {
    it.each(['lib="dom"', 'types="node"', 'path="../ui/theme.ts"'])(
      'reject /// <reference %s /> in engine code',
      async (reference) => {
        const messages = await lintAs(
          'src/engine/probe.ts',
          `/// <reference ${reference} />\n\nexport const one = 1;\n`,
        );

        expect(ruleIds(messages)).toContain(
          '@typescript-eslint/triple-slash-reference',
        );
      },
    );
  });

  describe('nondeterminism', () => {
    const nondeterministicCalls = [
      '',
      'globalThis.',
      'window.',
      'self.',
    ].flatMap((via) => [
      `${via}Math.random()`,
      `${via}Date.now()`,
      `new ${via}Date()`,
      `${via}Date()`,
    ]);

    it.each([
      ...nondeterministicCalls.map((call) => [
        call,
        `export const value = () => ${call};\n`,
      ]),
      [
        'a destructured Math.random',
        'const { random } = Math;\n\nexport const roll = random;\n',
      ],
    ])('reject %s in engine code', async (_, code) => {
      const messages = await lintAs('src/engine/probe.ts', code);

      expect(messages).toContainEqual(
        expect.objectContaining({
          message: expect.stringContaining(
            'The engine is deterministic',
          ) as unknown,
        }),
      );
    });

    it('allow deterministic Math and Date use in engine code', async () => {
      const messages = await lintAs(
        'src/engine/probe.ts',
        'export const values = () => [Math.floor(1.5), globalThis.Math.max(1, 2), new Date(0), Date.UTC(2026, 0, 1), globalThis.Date.UTC(2026, 0, 1)];\n',
      );

      expect(messages).toEqual([]);
    });

    it('allow nondeterministic calls in an engine test file', async () => {
      const messages = await lintAs(
        'src/engine/probe.test.ts',
        `export const values = () => [${nondeterministicCalls.join(', ')}];\n`,
      );

      expect(messages).toEqual([]);
    });
  });
});
