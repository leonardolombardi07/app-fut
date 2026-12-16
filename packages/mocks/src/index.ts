/*
 * The mock server and its seed scenario.
 * Storage and auth in this package are deliberately crude and are NOT a reference
 * for the real backend. See docs/architecture.md section 10.
 */
export * from './http'
export * from './ids'
export { seedPhotoPath } from './macacos/seed'
export { seedMediaPath } from './media-seed'
export * from './seed'
/* The rules live in `@repo/rules` (C22.8 step 8); the mock runs them and re-exports them for the web. */
export * from '@repo/rules'
