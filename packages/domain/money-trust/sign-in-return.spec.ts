import { describe, expect, it } from 'vitest'
import { returnPath, travelPath } from '@repo/domain/wire'

/*
 * Where a sign-in sends someone afterwards is trust: never another site, and
 * what rides an emailed link (C27.19) is opened by whoever holds the link, who
 * need not be the one who asked for it. So only a link people hand each other
 * travels, as a path alone.
 */

describe('returnPath: back here after signing in, in this browser', () => {
  it('keeps a page of this site', () => {
    expect(returnPath('/app/g/quinta?aba=caixa')).toBe('/app/g/quinta?aba=caixa')
    expect(returnPath('/i/grupo-quinta')).toBe('/i/grupo-quinta')
  })

  it('never leaves the site', () => {
    expect(returnPath('//evil.example/x')).toBeUndefined()
    expect(returnPath('https://evil.example/x')).toBeUndefined()
    expect(returnPath('/\\evil.example')).toBeUndefined()
    expect(returnPath('evil')).toBeUndefined()
  })

  it('is never the server or the sign-in pages, except a claim link', () => {
    expect(returnPath('/api/account/state')).toBeUndefined()
    expect(returnPath('/entrar')).toBeUndefined()
    expect(returnPath('/sair')).toBeUndefined()
    expect(returnPath('/entrar/vincular#secret')).toBe('/entrar/vincular#secret')
  })
})

describe('travelPath: what an emailed link may carry to the browser that opens it', () => {
  it('carries an invite, a public championship and a public profile', () => {
    expect(travelPath('/i/grupo-quinta')).toBe('/i/grupo-quinta')
    expect(travelPath('/c/copa-aterro')).toBe('/c/copa-aterro')
    expect(travelPath('/p/leo')).toBe('/p/leo')
  })

  it('carries the path alone, never a query or a fragment', () => {
    expect(travelPath('/i/grupo-quinta?entrar=1')).toBe('/i/grupo-quinta')
    expect(travelPath('/i/grupo-quinta#x')).toBe('/i/grupo-quinta')
  })

  it('never carries a claim link, a consent page or a screen of the app', () => {
    expect(travelPath('/entrar/vincular#secret')).toBeUndefined()
    expect(travelPath('/conectar?pedido=abc')).toBeUndefined()
    expect(travelPath('/app')).toBeUndefined()
    expect(travelPath('/app/g/quinta')).toBeUndefined()
    expect(travelPath('/i/grupo-quinta/outra')).toBeUndefined()
  })

  it('never leaves the site', () => {
    expect(travelPath('//evil.example/i/x')).toBeUndefined()
    expect(travelPath(undefined)).toBeUndefined()
  })
})
