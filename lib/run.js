import { glob } from 'node:fs/promises'
import { resolve } from 'node:path'
import { run } from 'node:test'

async function expandGlobs (patterns, options) {
  const files = new Set()
  for await (const file of glob(patterns, options)) {
    // Native glob can yield both a relative and an absolute match for one file.
    files.add(resolve(options.cwd, file))
  }
  return [...files]
}

export default async function runTests (config) {
  // This is a hack to override
  // https://github.com/nodejs/node/commit/d5c9adf3df
  delete process.env.NODE_TEST_CONTEXT

  const { cwd, files: inputFiles, pattern } = config
  let files = inputFiles || []
  const exclude = ['node_modules', ...(config.ignore || [])]

  // Expand glob patterns in files
  if (files.length > 0) {
    const expandedFiles = []
    const globs = []
    for (let i = 0; i < files.length; i += 1) {
      if (files[i].includes('*') === false) {
        expandedFiles.push(files[i])
        continue
      }
      const cleanPattern = files[i].replace(/^['"]/, '').replace(/['"]$/, '')
      if (cleanPattern[0] === '!') {
        exclude.push(cleanPattern.slice(1))
        continue
      }
      globs.push(cleanPattern)
    }

    files = globs.length > 0
      ? expandedFiles.concat(await expandGlobs(globs, { cwd, exclude }))
      : expandedFiles
  } else {
    files = await expandGlobs(pattern || '**/*.test.{js,mjs,cjs,ts,mts,cts}', { cwd, exclude })
  }

  return run({
    ...config,
    files,
    coverage: false
  })
}
