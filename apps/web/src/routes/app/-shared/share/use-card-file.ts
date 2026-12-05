import { useEffect, useEffectEvent, useState } from 'react'
import { drawCard, type ShareCard } from './share-image'

/** The card drawn as a file, and a URL the preview shows it from. */
export type CardFile = { key: string; file: File; url: string }

/**
 * Draws the card whenever what it shows changes, and only then: the card is
 * a new object on every render, so it is compared by its content. The file
 * is ready before anyone presses share, which then needs nothing awaited.
 */
export function useCardFile(card: ShareCard | undefined, name: string): CardFile | undefined {
  const key = card === undefined ? '' : JSON.stringify(card)
  const [drawn, setDrawn] = useState<CardFile>()
  const draw = useEffectEvent(() => (card === undefined ? undefined : drawCard(card, name)))
  useEffect(() => {
    let live = true
    let url: string | undefined
    void draw()
      ?.then((file) => {
        if (!live) return
        url = URL.createObjectURL(file)
        setDrawn({ key, file, url })
      })
      .catch(() => {
        /* A browser without a canvas keeps the text: the picture is only offered. */
      })
    return () => {
      live = false
      if (url !== undefined) URL.revokeObjectURL(url)
    }
  }, [key])
  /* An older drawing stays out of sight while the new one is made. */
  return drawn?.key === key ? drawn : undefined
}
