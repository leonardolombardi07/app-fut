import { writeFileSync } from 'node:fs'
import { renderCss } from '../src/index.ts'

const target = new URL('../src/tokens.css', import.meta.url)
writeFileSync(target, renderCss())
console.log(`Wrote ${target.pathname}`)
