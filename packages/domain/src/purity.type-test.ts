// Type-level test, checked by `tsc`. @repo/domain compiles without DOM or Node
// globals, so network and platform access cannot be reached even without an import.
// If the tsconfig `lib`/`types` restriction is loosened, these directives become
// unused and type-check fails.

// @ts-expect-error no network access in the domain
export const noFetch = typeof fetch

// @ts-expect-error no browser globals in the domain
export const noWindow = typeof window

// @ts-expect-error no Node globals in the domain
export const noProcess = typeof process
