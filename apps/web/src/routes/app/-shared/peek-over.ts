/**
 * Marks a full-screen layer a player may open over (a table in full screen,
 * the panel's own full screen). Any other dialog, such as a sheet, is modal:
 * a panel would open behind it, so a link there goes to the player's page.
 */
export const peekOver = { 'data-peek-over': '' } as const
