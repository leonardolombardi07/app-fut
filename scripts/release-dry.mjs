#!/usr/bin/env node
/*
 * The release workflow, read without running it: every step in order, whether
 * it runs in the mode asked for, the secrets and variables it would be given
 * (named, never read: none is set here), and the commands it runs with the
 * inputs filled in (docs/operations.md, "Deploying").
 *
 *   node scripts/release-dry.mjs                          an ordinary release
 *   node scripts/release-dry.mjs --two-hops --via <commit>  two hops, the store closed meanwhile
 *   node scripts/release-dry.mjs --workflow copy --job copy  another workflow, the same reading
 *
 * It proves the file parses and shows what each mode would do; what the
 * services answer only a real run proves. Exits 1 when the file does not parse
 * or a step names a secret that the first step does not check (the release
 * would then fail late instead of at once), except the optional Sentry token.
 * Two hops also check the web's way back (docs/operations.md, "Two hops in one
 * release"): via's web app is built before the store is closed, and deployed
 * after the window is finished, by a step that can neither fail the release
 * nor hang it.
 */

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import yaml from 'js-yaml'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const twoHops = args.includes('--two-hops')
const mode = twoHops ? 'two-hops' : 'ordinary'
const viaAt = args.indexOf('--via')
const via = viaAt === -1 ? '' : (args[viaAt + 1] ?? '')

/* Another workflow and job of it, for the same reading: `--workflow copy --job copy`. */
const fileAt = args.indexOf('--workflow')
const file = fileAt === -1 ? 'release' : (args[fileAt + 1] ?? '')
const jobAt = args.indexOf('--job')
const jobName = jobAt === -1 ? 'release' : (args[jobAt + 1] ?? '')
if (!/^[a-z-]+$/.test(file) || !/^[a-z-]+$/.test(jobName)) {
  console.log('--workflow and --job are names')
  process.exit(1)
}
const workflow = yaml.load(readFileSync(join(root, `.github/workflows/${file}.yml`), 'utf8'))
const job = workflow.jobs[jobName]
if (job === undefined) {
  console.log(`no job ${jobName} in ${file}.yml: ${Object.keys(workflow.jobs).join(', ')}`)
  process.exit(1)
}

/** `${{ ... }}` as the run would see it, where the inputs alone decide it. */
function fill(text) {
  return String(text).replace(/\$\{\{\s*([^}]+?)\s*\}\}/g, (_, expression) => {
    if (expression.startsWith('secrets.')) return `<secret ${expression.slice(8)}: absent>`
    if (expression.startsWith('vars.')) return `<variable ${expression.slice(5)}>`
    if (expression === 'inputs.via') return via || '<empty>'
    if (expression.startsWith('inputs.mode') || expression.startsWith('(inputs.mode')) return mode
    if (expression.startsWith('steps.')) return `<${expression}>`
    if (expression === 'runner.temp') return '<runner temp>'
    if (expression.startsWith('github.')) return `<${expression}>`
    return `<${expression}>`
  })
}

/** Whether the step runs: by the mode where the condition names only it, else "depends". */
function runs(condition) {
  if (condition === undefined) return 'yes'
  const text = String(condition)
  const mode = text
    .replaceAll("env.TWO_HOPS == 'true'", String(twoHops))
    .replaceAll("env.TWO_HOPS != 'true'", String(!twoHops))
  if (/\bfalse\b/.test(mode) && !/\|\|/.test(mode)) return 'no (this mode)'
  if (/failure\(\)/.test(text)) return `on failure: ${mode}`
  if (/steps\.|success\(\)|always\(\)/.test(text)) return `depends: ${mode}`
  return mode === 'true' ? 'yes' : `depends: ${mode}`
}

const checked = new Set()
const named = new Map()
let problems = 0
console.log(
  `${file}.yml, job ${jobName}: ${twoHops ? `${mode} through ${via || '<no via>'}` : 'ordinary'}`,
)
console.log(`trigger: ${JSON.stringify(workflow.on)}; job if: ${String(job.if)}`)
console.log(`inputs: ${JSON.stringify(Object.keys(workflow.on.workflow_dispatch?.inputs ?? {}))}`)
console.log('')
job.steps.forEach((step, index) => {
  const title = step.name ?? step.uses ?? step.run?.split('\n')[0]
  const secrets = Object.entries(step.env ?? {})
    .filter(([, value]) => /secrets\./.test(String(value)))
    .map(([key, value]) => `${key}=${fill(value)}`)
  for (const value of Object.values(step.env ?? {})) {
    const found = /secrets\.([A-Z_]+)/.exec(String(value))
    if (found) named.set(found[1], title)
  }
  if (index === 0) {
    for (const value of Object.values(step.env ?? {})) {
      const found = /secrets\.([A-Z_]+)/.exec(String(value))
      if (found) checked.add(found[1])
    }
  }
  console.log(`${String(index + 1).padStart(2)}. ${title}`)
  console.log(`    runs: ${runs(step.if)}`)
  if (secrets.length > 0) console.log(`    secrets: ${secrets.join(', ')}`)
  if (step.uses) console.log(`    uses: ${step.uses}`)
  if (step.run) {
    for (const line of fill(step.run).trimEnd().split('\n')) console.log(`    | ${line}`)
  }
})

/** The index of the first step whose name matches, or -1. */
function stepAt(pattern) {
  return job.steps.findIndex((step) => pattern.test(String(step.name ?? '')))
}

/** The steps that must keep their place for the web's way back after two hops. */
function wayBackProblems() {
  const build = stepAt(/^Build via's web app/)
  const close = stepAt(/^Close the store$/)
  const finish = stepAt(/^Finish the window$/)
  const deploy = stepAt(/^Deploy via's web app/)
  const found = []
  if (build === -1) found.push("no step builds via's web app")
  else if (close !== -1 && build > close)
    found.push("via's web app is built after the store is closed")
  if (deploy === -1) found.push("no step deploys via's web app")
  else {
    const step = job.steps[deploy]
    if (finish === -1 || deploy < finish)
      found.push("via's web app is deployed before the window is finished")
    if (step['continue-on-error'] !== true)
      found.push("deploying via's web app could fail a release that succeeded")
    if (typeof step['timeout-minutes'] !== 'number')
      found.push("deploying via's web app has no timeout")
  }
  return found
}
if (twoHops && file === 'release' && jobName === 'release') {
  for (const problem of wayBackProblems()) {
    console.log(`PROBLEM: ${problem}`)
    problems += 1
  }
}

for (const [secret, step] of named) {
  if (!checked.has(secret) && secret !== 'SENTRY_AUTH_TOKEN') {
    console.log(`PROBLEM: "${step}" uses ${secret}, which the first step does not check`)
    problems += 1
  }
}
process.exit(problems > 0 ? 1 : 0)
