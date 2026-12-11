import { type MessageKey } from '@repo/i18n'
import { LegalPage, type LegalPart } from '../../-shared/legal-page'

/** The terms' sections. Anchors stay stable once published. */
const parts: LegalPart[] = [
  {
    anchor: 'quem-oferece',
    title: 'terms.who.title',
    blocks: [{ kind: 'text', id: 'terms.who.body' }, { kind: 'provider' }],
  },
  {
    anchor: 'aceitacao',
    title: 'terms.accept.title',
    blocks: [{ kind: 'text', id: 'terms.accept.1' }],
  },
  {
    anchor: 'servico',
    title: 'terms.service.title',
    blocks: [
      { kind: 'text', id: 'terms.service.1' },
      { kind: 'text', id: 'terms.service.2' },
    ],
  },
  {
    anchor: 'quem-pode-usar',
    title: 'terms.eligibility.title',
    blocks: [
      { kind: 'text', id: 'terms.eligibility.1' },
      { kind: 'text', id: 'terms.eligibility.2' },
    ],
  },
  {
    anchor: 'conta',
    title: 'terms.account.title',
    blocks: [
      { kind: 'text', id: 'terms.account.1' },
      { kind: 'text', id: 'terms.account.2' },
    ],
  },
  {
    anchor: 'grupos',
    title: 'terms.groups.title',
    blocks: [
      { kind: 'text', id: 'terms.groups.1' },
      { kind: 'text', id: 'terms.groups.2' },
    ],
  },
  {
    anchor: 'conteudo',
    title: 'terms.content.title',
    blocks: [
      { kind: 'text', id: 'terms.content.1' },
      { kind: 'text', id: 'terms.content.2' },
      { kind: 'text', id: 'terms.content.3' },
      { kind: 'text', id: 'terms.content.4' },
    ],
  },
  {
    anchor: 'conduta',
    title: 'terms.conduct.title',
    blocks: [
      { kind: 'text', id: 'terms.conduct.body' },
      {
        kind: 'list',
        ids: [
          'terms.conduct.1',
          'terms.conduct.2',
          'terms.conduct.3',
          'terms.conduct.4',
          'terms.conduct.5',
          'terms.conduct.6',
        ],
      },
    ],
  },
  {
    anchor: 'dinheiro',
    title: 'terms.money.title',
    blocks: [
      { kind: 'text', id: 'terms.money.1' },
      { kind: 'text', id: 'terms.money.2' },
      { kind: 'text', id: 'terms.money.3' },
    ],
  },
  {
    anchor: 'terceiros',
    title: 'terms.third.title',
    blocks: [{ kind: 'text', id: 'terms.third.1' }],
  },
  { anchor: 'propriedade', title: 'terms.ip.title', blocks: [{ kind: 'text', id: 'terms.ip.1' }] },
  {
    anchor: 'garantias',
    title: 'terms.warranty.title',
    blocks: [
      { kind: 'text', id: 'terms.warranty.1' },
      { kind: 'text', id: 'terms.warranty.2' },
    ],
  },
  {
    anchor: 'responsabilidade',
    title: 'terms.liability.title',
    blocks: [
      { kind: 'text', id: 'terms.liability.1' },
      { kind: 'text', id: 'terms.liability.2' },
    ],
  },
  {
    anchor: 'encerramento',
    title: 'terms.end.title',
    blocks: [
      { kind: 'text', id: 'terms.end.1' },
      { kind: 'text', id: 'terms.end.2' },
      { kind: 'text', id: 'terms.end.3' },
    ],
  },
  {
    anchor: 'privacidade',
    title: 'terms.privacy.title',
    blocks: [
      { kind: 'text', id: 'terms.privacy.1' },
      { kind: 'link', to: '/privacidade', id: 'terms.privacy.link', testId: 'terms-privacy' },
    ],
  },
  {
    anchor: 'mudancas',
    title: 'terms.changes.title',
    blocks: [{ kind: 'text', id: 'terms.changes.1' }],
  },
  {
    anchor: 'lei-e-foro',
    title: 'terms.law.title',
    blocks: [
      { kind: 'text', id: 'terms.law.1' },
      { kind: 'text', id: 'terms.law.2' },
    ],
  },
  {
    anchor: 'contato',
    title: 'terms.contact.title',
    blocks: [{ kind: 'text', id: 'terms.contact.1' }],
  },
]

const summary: MessageKey[] = [
  'terms.summary.1',
  'terms.summary.2',
  'terms.summary.3',
  'terms.summary.4',
]

export function Terms() {
  return (
    <LegalPage
      testId="terms"
      kickerId="terms.kicker"
      titleId="terms.title"
      updatedId="terms.updated"
      summaryTitleId="terms.summary.title"
      summary={summary}
      parts={parts}
    />
  )
}
