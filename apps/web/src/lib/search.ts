/** Case and accents do not matter: "jogao" finds "Jogão", "joao" finds "João". */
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
