/*
 * Finding by words, one rule for the device and the API (the venue
 * directory, the screens' own filters). A leaf: it imports nothing, so a
 * screen that only filters text pulls in nothing else.
 */

/** Case and accents do not matter: "joao" finds the name with its accent. */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** The words of a search, each to be found somewhere: "ra mei" is two needles. */
export function needlesOf(query: string): string[] {
  return normalize(query).split(/\s+/).filter(Boolean)
}
