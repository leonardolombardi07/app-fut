/**
 * Marks a full-screen layer a player may open over. Any other dialog is modal:
 * a panel would open behind it, so a link there goes to the player's page. A
 * side panel shown as a sheet on a phone is marked by `Sheet`'s `openOver`.
 */
export const peekOver = { 'data-peek-over': '' } as const
