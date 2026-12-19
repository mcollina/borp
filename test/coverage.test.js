import { test } from 'node:test'
import { match, doesNotMatch, fail, equal, AssertionError } from 'node:assert'
import { execa } from 'execa'
import { join } from 'desm'
import { mkdtemp, rm, cp, access, writeFile } from 'node:fs/promises'
import path from 'node:path'

delete process.env.GITHUB_ACTION
const borp = join(import.meta.url, '..', 'borp.js')

test('coverage', async () => {
  const res = await execa('node', [
    borp,
    '--coverage'
  ], {
    cwd: join(import.meta.url, '..', 'fixtures', 'ts-esm')
  })

  match(res.stdout, /% Stmts/)
  match(res.stdout, /All files/)
  match(res.stdout, /add\.ts/)
})

test('coverage supports html reporter', async () => {
  const repoRoot = path.dirname(borp)
  const tmpDir = await mkdtemp(path.join(repoRoot, '.test-coverage-html-'))
  const fixtureDir = join(import.meta.url, '..', 'fixtures', 'ts-esm')
  const cwd = path.join(tmpDir, 'project')

  try {
    await cp(fixtureDir, cwd, { recursive: true })
    const res = await execa('node', [
      borp,
      '--coverage',
      '--coverage-html'
    ], {
      cwd
    })

    match(res.stdout, /% Stmts/)
    await access(path.join(cwd, 'coverage', 'index.html'))
  } finally {
    await rm(tmpDir, { recursive: true, force: true })
  }
})

test('coverage discovers untested files with all enabled', async (t) => {
  const cwd = await mkdtemp(path.join(path.dirname(borp), '.test-coverage-all-'))
  t.after(() => rm(cwd, { recursive: true, force: true }))

  await Promise.all([
    writeFile(path.join(cwd, 'example.test.cjs'), "require('node:test')('example', () => {})\n"),
    writeFile(path.join(cwd, 'untested.cjs'), 'module.exports = 42\n'),
    writeFile(path.join(cwd, 'excluded.cjs'), 'module.exports = 0\n'),
    writeFile(path.join(cwd, '.c8rc.json'), JSON.stringify({
      all: true,
      include: ['*.cjs'],
      exclude: ['excluded.cjs']
    }))
  ])

  const { stdout } = await execa('node', [borp, '--coverage'], { cwd })
  match(stdout, /untested\.cjs\s*\|\s*0\s*\|/)
  doesNotMatch(stdout, /excluded\.cjs/)
})

test('coverage excludes', async () => {
  const res = await execa('node', [
    borp,
    '-C',
    '--coverage-exclude=src'
  ], {
    cwd: join(import.meta.url, '..', 'fixtures', 'ts-esm')
  })

  match(res.stdout, /% Stmts/)
  match(res.stdout, /All files/)
  doesNotMatch(res.stdout, /add\.ts/)
  // The test files are shown
  match(res.stdout, /add\.test\.ts/)
  match(res.stdout, /add2\.test\.ts/)
})

test('borp should return right error when check coverage is active with default thresholds', async (t) => {
  try {
    await execa('node', [
      borp,
      '--coverage',
      '--check-coverage'
    ], {
      cwd: join(import.meta.url, '..', 'fixtures', 'ts-esm-check-coverage')
    })
    fail('Should not complete borp without error')
  } catch (e) {
    if (e instanceof AssertionError) {
      throw e
    }

    equal(e.exitCode, 1)
    match(e.stderr, /ERROR: Coverage for lines \(\d+(?:.\d+)?%\) does not meet global threshold \(100%\)/)
    match(e.stderr, /ERROR: Coverage for functions \(\d+(?:.\d+)?%\) does not meet global threshold \(100%\)/)
    match(e.stderr, /ERROR: Coverage for statements \(\d+(?:.\d+)?%\) does not meet global threshold \(100%\)/)
  }
})

test('borp should return right error when check coverage is active with defined thresholds', async (t) => {
  try {
    await execa('node', [
      borp,
      '--coverage',
      '--check-coverage',
      '--lines=80',
      '--functions=50',
      '--statements=0',
      '--branches=100'
    ], {
      cwd: join(import.meta.url, '..', 'fixtures', 'ts-esm-check-coverage')
    })
    fail('Should not complete borp without error')
  } catch (e) {
    if (e instanceof AssertionError) {
      throw e
    }

    equal(e.exitCode, 1)
    match(e.stderr, /ERROR: Coverage for lines \(\d+(?:.\d+)?%\) does not meet global threshold \(80%\)/)
  }
})
