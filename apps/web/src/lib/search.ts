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
