import { writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'

/*
 * The package's sources import each other without an extension, as the
 * bundler and TypeScript expect. Node does not guess one, so a relative
 * import that does not resolve as written is tried again as a `.ts` file.
 */
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context)
    } catch (error) {
      if (!specifier.startsWith('.') || /\.[a-z]+$/i.test(specifier)) throw error
      return next(`${specifier}.ts`, context)
    }
  },
})

const { renderCss } = await import('../src/index.ts')
const target = new URL('../src/tokens.css', import.meta.url)
writeFileSync(target, renderCss())
console.log(`Wrote ${target.pathname}`)
