/*
 * Getting a message out of the app: the phone's share sheet where there is
 * one, WhatsApp's own link everywhere, and the clipboard. Called from a
 * click, with nothing awaited before it where it can be helped, since a share
 * sheet and a new tab both need the click's user activation.
 */

/** WhatsApp's marks, which a name must not carry or it would bold half the message. */
const marks = /[*_~`]/g

/** A name or label as it goes into a WhatsApp message: without the app's formatting marks. */
export function plain(text: string): string {
  return text.replace(marks, '')
}

/** WhatsApp's link that opens a chat picker with the message typed in. */
export function whatsAppHref(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`
}

/** Whether this browser has a share sheet at all. */
export function sharesText(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function'
}

/** Whether the share sheet takes these files together, e.g. pictures for WhatsApp. */
export function sharesFiles(files: readonly File[]): boolean {
  return (
    sharesText() &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [...files] })
  )
}

/** What a share came to. `cancelled`: the person closed the sheet, nothing to report. */
export type SendOutcome = 'sent' | 'cancelled' | 'failed'

function outcomeOf(error: unknown): SendOutcome {
  return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed'
}

export async function shareText(text: string): Promise<SendOutcome> {
  try {
    await navigator.share({ text })
    return 'sent'
  } catch (error) {
    return outcomeOf(error)
  }
}

export async function shareFiles(files: readonly File[], text: string): Promise<SendOutcome> {
  try {
    await navigator.share({ files: [...files], text })
    return 'sent'
  } catch (error) {
    return outcomeOf(error)
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Saves a file where the browser has no share sheet for it. */
function download(file: File): void {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = file.name
  link.click()
  /* After the click has read it. */
  window.setTimeout(() => {
    URL.revokeObjectURL(url)
  }, 1000)
}

/** Between two downloads: browsers drop or question several started at once. */
const downloadGap = 400

/**
 * Saves files where the browser has no share sheet for them, one after the
 * other. The first starts at once, while the click still counts.
 */
export function downloadAll(files: readonly File[]): void {
  files.forEach((file, index) => {
    if (index === 0) download(file)
    else
      window.setTimeout(() => {
        download(file)
      }, index * downloadGap)
  })
}

/**
 * Opens WhatsApp in a new tab once the message is ready, for a message whose
 * link is made on sending (an invite). The tab is opened at once, while the
 * click still counts, and pointed at WhatsApp when the message arrives.
 */
export async function openWhatsAppWhenReady(message: Promise<string>): Promise<void> {
  const tab = window.open('', '_blank')
  const text = await message
  if (tab) {
    tab.opener = null
    tab.location.href = whatsAppHref(text)
  } else {
    window.location.href = whatsAppHref(text)
  }
}
