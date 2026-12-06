import { useEffect, useEffectEvent, useState } from 'react'
import { drawCard, type ShareCard } from './share-image'

/** A card to draw, the name its file goes out under, and what it shows (a team), for its preview. */
export type CardToDraw = { card: ShareCard; name: string; label?: string }

/** A card drawn as a file, a URL the preview shows it from, and what it shows. */
export type CardFile = { file: File; url: string; label: string | undefined }

/**
 * Draws the cards whenever what they show changes, and only then: the cards
 * are new objects on every render, so they are compared by their content. The
 * files are ready before anyone presses share, which then needs nothing
 * awaited. All or nothing: a send is never of some of the pictures.
 */
export function useCardFiles(
  cards: readonly CardToDraw[] | undefined,
): readonly CardFile[] | undefined {
  const key = cards === undefined ? '' : JSON.stringify(cards)
  const [drawn, setDrawn] = useState<{ key: string; files: readonly CardFile[] }>()
  const draw = useEffectEvent(() =>
    cards === undefined
      ? undefined
      : Promise.all(cards.map((entry) => drawCard(entry.card, entry.name))).then((files) => ({
          files,
          labels: cards.map((entry) => entry.label),
        })),
  )
  useEffect(() => {
    let live = true
    let urls: readonly string[] = []
    void draw()
      ?.then(({ files, labels }) => {
        if (!live) return
        const made = files.map((file, index) => ({
          file,
          url: URL.createObjectURL(file),
          label: labels[index],
        }))
        urls = made.map((entry) => entry.url)
        setDrawn({ key, files: made })
      })
      .catch(() => {
        /* A browser without a canvas keeps the text: the picture is only offered. */
      })
    return () => {
      live = false
      for (const url of urls) URL.revokeObjectURL(url)
    }
  }, [key])
  /* An older drawing stays out of sight while the new one is made. */
  return drawn?.key === key ? drawn.files : undefined
}
