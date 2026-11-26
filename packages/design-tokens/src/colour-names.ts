/*
 * Colours as people in Brazil name a team's shirt. Matched without accents,
 * case or extra spaces, so "Grena" and "grená" are the same colour. Colour
 * data, like the kits: what the picker reads a typed name as.
 */
const names: Record<string, string> = {
  amarelo: '#ffd60a',
  'amarelo canario': '#ffef00',
  azul: '#1f57e0',
  'azul celeste': '#5fb4f0',
  celeste: '#5fb4f0',
  'azul claro': '#6fb7ff',
  'azul marinho': '#0b2a5b',
  marinho: '#0b2a5b',
  'azul royal': '#2846c7',
  bege: '#e3cfa8',
  branco: '#ffffff',
  bordo: '#6d0f24',
  vinho: '#7b1530',
  grena: '#7a1f2b',
  cinza: '#8a8f98',
  'cinza escuro': '#4a4e55',
  chumbo: '#3b3f45',
  dourado: '#c9a227',
  ouro: '#c9a227',
  prata: '#c0c4cb',
  laranja: '#ff6a13',
  lilas: '#b493e0',
  marrom: '#6b4226',
  preto: '#000000',
  rosa: '#f06ba8',
  'rosa choque': '#ff1f8e',
  pink: '#ff1f8e',
  roxo: '#6b2fb5',
  violeta: '#7f3fbf',
  turquesa: '#21c2b6',
  'verde agua': '#4fd1c5',
  verde: '#0a7d3c',
  'verde bandeira': '#009c3b',
  'verde escuro': '#0b4d2a',
  'verde limao': '#9be22d',
  'verde musgo': '#4e6b2f',
  'verde oliva': '#6b7a2a',
  limao: '#c8f02f',
  vermelho: '#c8101e',
  coral: '#ff6f61',
  salmao: '#fa8072',
  ciano: '#00b8d9',
  creme: '#f4ecd6',
  mostarda: '#d4a017',
  cobre: '#b87333',
  bronze: '#a97142',
  neon: '#ccff00',
}

function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The hex value a colour's name stands for, or `undefined` for a name nobody knows. */
export function namedColour(name: string): string | undefined {
  return names[plain(name)]
}
