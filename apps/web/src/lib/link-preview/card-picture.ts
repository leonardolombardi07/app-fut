import { messageText as text } from '@/lib/messages'
import { cards, isSiteCard, type CardName } from './cards'
import { type Picture } from './share-image'

/** A card as a picture: its page's name, its headline, its sentence. */
export function cardPicture(name: CardName): Picture {
  const card = cards[name]
  return {
    register: card.register,
    kicker: text(card.title),
    headline: text(card.headline),
    line: text(card.description),
    signed: !isSiteCard(name),
  }
}
