import { test } from 'node:test'
import { strictEqual } from 'node:assert'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execa } from 'execa'

const borp = fileURLToPath(new URL('../borp.js', import.meta.url))
const cases = [
  { name: 'default discovery', args: [], selected: true },
  { name: 'matching pattern', args: ['--pattern', '*.test.cjs'], selected: true },
  { name: 'unmatched pattern', args: ['--pattern', 'missing/*.test.cjs'] },
  { name: 'pattern with literal single quotes', args: ['--pattern', "'*.test.cjs'"] },
  { name: 'unmatched positional glob', args: ['missing/*.test.cjs'] },
  { name: 'backslashes in patterns are not escapes', args: ['--pattern', 'unrelated\\.test.cjs'] },
  { name: 'ignore all tests', args: ['--ignore', '**/*.test.cjs'] },
  { name: 'positive and negative globs', args: ['*.test.cjs', '!*.test.cjs'] },
  { name: 'unmatched config glob', args: [], config: 'files:\n  - "missing/*.test.cjs"\n' },
  {
    name: 'wildcard ignore does not match an explicitly selected dotfile',
    args: ['--pattern', '.*.test.cjs', '--ignore', '*.test.cjs'],
    file: '.hidden.test.cjs',
    selected: true
  },
  {
    name: 'ignore can match a leading dot explicitly',
    args: ['--pattern', '.*.test.cjs', '--ignore', '.*.test.cjs'],
    file: '.hidden.test.cjs'
  },
  {
    name: 'root node_modules stays ignored even when a hidden directory is selected',
    args: ['--pattern', 'node_modules/.cache/*.test.cjs'],
    file: 'node_modules/.cache/dependency.test.cjs'
  },
  {
    name: 'overlapping absolute and relative globs only run a file once',
    args: cwd => ['*.test.cjs', join(cwd, '*.test.cjs')],
    selected: true
  }
]

for (const { name, args, selected = false, config, file = 'unrelated.test.cjs' } of cases) {
  test(`test selection: ${name}`, async (t) => {
    const cwd = await mkdtemp(join(tmpdir(), 'borp-test-selection-'))
    t.after(() => rm(cwd, { recursive: true, force: true }))
    const filename = join(cwd, file)
    await mkdir(dirname(filename), { recursive: true })
    await writeFile(filename, `
      const { test } = require('node:test')
      const { appendFileSync } = require('node:fs')
      test('selected test', () => appendFileSync('executed.txt', 'yes'))
    `)
    // Do not inherit BORP_CONF_FILE from the environment running this test.
    await writeFile(join(cwd, '.borp.yaml'), config || '{}\n')
    const positionals = typeof args === 'function' ? args(cwd) : args
    const { exitCode } = await execa(process.execPath, [borp, ...positionals], {
      cwd,
      timeout: 10000,
      env: { BORP_CONF_FILE: join(cwd, '.borp.yaml'), GITHUB_ACTIONS: undefined }
    })

    strictEqual(exitCode, 0)
    const marker = join(cwd, 'executed.txt')
    strictEqual(existsSync(marker) ? await readFile(marker, 'utf8') : '', selected ? 'yes' : '')
  })
}
