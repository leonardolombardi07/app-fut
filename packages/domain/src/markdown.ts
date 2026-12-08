import { z } from 'zod'

/*
 * Rich text people write in the app (a play described, a comment) is stored
 * as its Markdown source and never as HTML. Every client renders it with the
 * same reduced syntax and no raw HTML (architecture.md, section 23).
 */

/**
 * The heading levels writers are offered: a title and a subtitle. A deeper
 * one still renders, as the subtitle; a level-one heading as the title.
 */
export const markdownHeadingLevels = [2, 3] as const
export type MarkdownHeadingLevel = (typeof markdownHeadingLevels)[number]

/** The longest text one description can hold, in characters. */
export const maxMarkdownLength = 2000

/** Markdown source, trimmed. Rendering, never storage, decides what it looks like. */
export const Markdown = z.string().trim().min(1).max(maxMarkdownLength).brand<'Markdown'>()
export type Markdown = z.infer<typeof Markdown>

/**
 * The text of a description without its markup, on one line: for a row that
 * shows a preview, a notice or an accessible name. Never parsed as HTML.
 */
export function plainTextOf(source: Markdown | string): string {
  return (
    source
      /* Links and autolinks keep their text. */
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/<((?:https?:\/\/|mailto:)[^>\s]+)>/g, '$1')
      /* A divider says nothing; before the list markers, which `- - -` would look like. */
      .replace(/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/gm, '')
      /* Block markers at the start of a line: quotes, lists, headings. */
      .replace(/^\s{0,3}(?:>\s?|[-*+]\s+|\d+[.)]\s+|#{1,6}\s+)/gm, '')
      /* Emphasis, strike-through and code marks. */
      .replace(/(\*\*|__|~~|\*|_|`)/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  )
}
