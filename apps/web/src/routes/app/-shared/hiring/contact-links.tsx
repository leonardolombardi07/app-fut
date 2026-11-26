import { formatPhone, type ContactLink } from '@repo/domain'
import { AtSign, MessageCircle, Phone } from 'lucide-react'
import { FormattedMessage } from 'react-intl'
import { buttonClass } from '@/components/ui/button'
import { cn } from '@/lib/cn'

const icons = { whatsapp: MessageCircle, phone: Phone, instagram: AtSign } as const

/** What a link says: the app's name for WhatsApp, the number, the handle. */
export function ContactText({ link }: { link: ContactLink }) {
  switch (link.channel) {
    case 'whatsapp':
      return <FormattedMessage id="contact.open.whatsapp" />
    case 'phone':
      return <>{formatPhone(link.value)}</>
    case 'instagram':
      return <FormattedMessage id="contact.open.instagram" values={{ handle: link.value }} />
  }
}

/**
 * How to reach someone, as links that open the app for each: a WhatsApp chat,
 * a phone call, the Instagram profile. Only what the viewer may see is passed
 * in. Base register: plain buttons, no brand colours.
 */
export function ContactLinks({
  links,
  layout = 'row',
  testId,
}: {
  links: readonly ContactLink[]
  /** `row` wraps buttons side by side; `stack` puts one per line, for a narrow column. */
  layout?: 'row' | 'stack'
  testId?: string
}) {
  if (links.length === 0) return null
  return (
    <ul
      className={cn('flex gap-2', layout === 'row' ? 'flex-wrap' : 'flex-col')}
      data-testid={testId}
    >
      {links.map((link) => {
        const Icon = icons[link.channel]
        const external = link.channel !== 'phone'
        return (
          <li key={link.channel}>
            <a
              href={link.href}
              {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
              className={cn(
                buttonClass({ variant: 'secondary', size: 'sm' }),
                'gap-2',
                layout === 'stack' && 'w-full',
              )}
              data-testid={`contact-${link.channel}`}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              <span className="truncate">
                <ContactText link={link} />
              </span>
              {external ? (
                <span className="sr-only">
                  <FormattedMessage id="contact.newTab" />
                </span>
              ) : null}
            </a>
          </li>
        )
      })}
    </ul>
  )
}
