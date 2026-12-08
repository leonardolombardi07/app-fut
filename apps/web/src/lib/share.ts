export type ShareOutcome = 'shared' | 'copied' | 'failed'

/**
 * Organizer broadcasts stay free: this produces a message for whatever channel
 * the group already uses.
 */
export async function shareOrCopy(content: { text: string; url: string }): Promise<ShareOutcome> {
  try {
    if (typeof navigator.share === 'function') {
      await navigator.share(content)
      return 'shared'
    }
    await navigator.clipboard.writeText(content.text)
    return 'copied'
  } catch {
    /* The user closing the share sheet also lands here; nothing to report. */
    return 'failed'
  }
}

export function absoluteUrl(path: string): string {
  return new URL(path, window.location.origin).toString()
}
