/**
 * A small stable hash for tie-breaks. The domain has no randomness, and breaking
 * ties by id would always sit the same people out.
 */
export function stableHash(text: string): number {
  let hash = 2_166_261_126
  for (let index = 0; index < text.length; index++) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16_777_619)
  }
  return hash >>> 0
}
