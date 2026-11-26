import { readFileSync, writeFileSync } from 'node:fs'
import { commandNames, resourceNames } from '@repo/domain'
import { describe, expect, it } from 'vitest'
import { buildOpenApi, renderOpenApi } from './openapi'

const file = new URL('../openapi.json', import.meta.url)

describe('OpenAPI document', () => {
  it('is up to date with the contract (run `generate` if this fails)', () => {
    if (process.env.UPDATE_OPENAPI === '1') writeFileSync(file, renderOpenApi())
    const onDisk = readFileSync(file, 'utf8').replaceAll('\r\n', '\n')
    expect(onDisk).toBe(renderOpenApi())
  })

  it('has one path per resource and per command, and one for files', () => {
    const paths = Object.keys(buildOpenApi().paths as Record<string, unknown>)
    expect(paths).toHaveLength(resourceNames.length + commandNames.length + 1)
  })
})
