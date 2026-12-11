/*
 * Makes the key the API signs signal tokens with (`SIGNALS_KEY`,
 * src/signals.ts): an EC P-256 private JWK, written to a file of the owner's
 * choosing and never printed. Run by the owner, never by an agent:
 *
 *   node scripts/signals-key.mjs <private-key-file> [issuer <folder>]
 *
 * With an issuer and a folder it also writes what a host must serve for the
 * trial (docs/backend.md, "Signals"): `<folder>/.well-known/openid-configuration`
 * and `<folder>/jwks`, public only. In production the API serves both itself.
 */
import { webcrypto } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [file, issuer, folder] = process.argv.slice(2)
if (file === undefined) {
  console.error('Usage: node scripts/signals-key.mjs <private-key-file> [issuer <folder>]')
  process.exit(2)
}
if (existsSync(file)) {
  console.error(
    `${file} exists: a key is never overwritten (tokens signed with it would stop working)`,
  )
  process.exit(1)
}
const pair = await webcrypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, [
  'sign',
  'verify',
])
const kid = `signals-${new Date().toISOString().slice(0, 10)}`
const secret = { ...(await webcrypto.subtle.exportKey('jwk', pair.privateKey)), kid }
writeFileSync(file, JSON.stringify(secret), { mode: 0o600 })
const { x, y } = await webcrypto.subtle.exportKey('jwk', pair.publicKey)
const publicKey = { kty: 'EC', crv: 'P-256', x, y, kid, alg: 'ES256', use: 'sig' }
console.log(`Private key written to ${file} (its whole content is SIGNALS_KEY). Public key ${kid}:`)
console.log(JSON.stringify(publicKey))
if (issuer !== undefined && folder !== undefined) {
  const iss = issuer.replace(/\/+$/, '')
  mkdirSync(join(folder, '.well-known'), { recursive: true })
  writeFileSync(
    join(folder, '.well-known', 'openid-configuration'),
    JSON.stringify({
      issuer: iss,
      jwks_uri: `${iss}/jwks`,
      id_token_signing_alg_values_supported: ['ES256'],
      response_types_supported: ['id_token'],
      subject_types_supported: ['public'],
    }),
  )
  writeFileSync(join(folder, 'jwks'), JSON.stringify({ keys: [publicKey] }))
  console.log(`Issuer files for ${iss} written to ${folder}`)
}
