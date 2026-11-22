export type ShareOutcome = 'shared' | 'copied' | 'failed'

/**
 * Hand a link to the phone's share sheet, or copy it where there is none.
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

/** Absolute URL of an in-app path, for links that leave the app. */
export function absoluteUrl(path: string): string {
  return new URL(path, window.location.origin).toString()
}
