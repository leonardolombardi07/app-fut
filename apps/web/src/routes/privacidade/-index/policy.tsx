import { type MessageKey } from '@repo/i18n'
import { LegalPage, type LegalPart } from '../../-shared/legal-page'

/*
 * The privacy policy's sections, in the order the LGPD's reader expects:
 * who answers, what, why, who sees, minors, sharing, abroad, how long,
 * cookies, security, rights, changes. Anchors stay stable once published.
 */

const parts: LegalPart[] = [
  {
    anchor: 'quem-cuida',
    title: 'privacy.who.title',
    blocks: [
      { kind: 'text', id: 'privacy.who.body' },
      { kind: 'contact' },
      { kind: 'text', id: 'privacy.who.groups' },
    ],
  },
  {
    anchor: 'o-que-guardamos',
    title: 'privacy.what.title',
    blocks: [
      { kind: 'text', id: 'privacy.what.body' },
      {
        kind: 'list',
        ids: [
          'privacy.what.1',
          'privacy.what.2',
          'privacy.what.3',
          'privacy.what.4',
          'privacy.what.5',
          'privacy.what.6',
          'privacy.what.7',
        ],
      },
    ],
  },
  {
    anchor: 'perfil-criado-por-outros',
    title: 'privacy.added.title',
    blocks: [
      { kind: 'text', id: 'privacy.added.1' },
      { kind: 'text', id: 'privacy.added.2' },
    ],
  },
  {
    anchor: 'para-que',
    title: 'privacy.why.title',
    blocks: [
      { kind: 'text', id: 'privacy.why.body' },
      {
        kind: 'list',
        ids: [
          'privacy.why.use.1',
          'privacy.why.use.2',
          'privacy.why.use.3',
          'privacy.why.use.4',
          'privacy.why.use.5',
          'privacy.why.use.6',
        ],
      },
      { kind: 'text', id: 'privacy.why.bases' },
      { kind: 'text', id: 'privacy.why.sensitive' },
    ],
  },
  {
    anchor: 'quem-ve',
    title: 'privacy.see.title',
    blocks: [
      { kind: 'text', id: 'privacy.see.1' },
      { kind: 'text', id: 'privacy.see.2' },
      { kind: 'text', id: 'privacy.see.3' },
    ],
  },
  {
    anchor: 'menores',
    title: 'privacy.minors.title',
    blocks: [
      { kind: 'text', id: 'privacy.minors.1' },
      { kind: 'text', id: 'privacy.minors.2' },
    ],
  },
  {
    anchor: 'compartilhamento',
    title: 'privacy.where.title',
    blocks: [
      { kind: 'text', id: 'privacy.where.body' },
      {
        kind: 'list',
        ids: [
          'privacy.where.1',
          'privacy.where.2',
          'privacy.where.3',
          'privacy.where.4',
          'privacy.where.5',
        ],
      },
    ],
  },
  {
    anchor: 'exterior',
    title: 'privacy.transfer.title',
    blocks: [{ kind: 'text', id: 'privacy.transfer.body' }],
  },
  {
    anchor: 'quanto-tempo',
    title: 'privacy.keep.title',
    blocks: [
      { kind: 'text', id: 'privacy.keep.1' },
      { kind: 'text', id: 'privacy.keep.2' },
      { kind: 'text', id: 'privacy.keep.3' },
    ],
  },
  {
    anchor: 'cookies',
    title: 'privacy.cookies.title',
    blocks: [
      { kind: 'text', id: 'privacy.cookies.1' },
      { kind: 'text', id: 'privacy.cookies.2' },
    ],
  },
  {
    anchor: 'seguranca',
    title: 'privacy.security.title',
    blocks: [{ kind: 'text', id: 'privacy.security.body' }],
  },
  {
    anchor: 'seus-direitos',
    title: 'privacy.rights.title',
    blocks: [
      { kind: 'text', id: 'privacy.rights.body' },
      {
        kind: 'list',
        ids: [
          'privacy.rights.1',
          'privacy.rights.2',
          'privacy.rights.3',
          'privacy.rights.4',
          'privacy.rights.5',
          'privacy.rights.6',
          'privacy.rights.7',
          'privacy.rights.8',
          'privacy.rights.9',
        ],
      },
      { kind: 'text', id: 'privacy.rights.how' },
      { kind: 'text', id: 'privacy.rights.erase' },
      { kind: 'text', id: 'privacy.rights.object' },
    ],
  },
  {
    anchor: 'mudancas',
    title: 'privacy.changes.title',
    blocks: [{ kind: 'text', id: 'privacy.changes.body' }],
  },
]

const summary: MessageKey[] = [
  'privacy.summary.1',
  'privacy.summary.2',
  'privacy.summary.3',
  'privacy.summary.4',
  'privacy.summary.5',
]

export function Policy() {
  return (
    <LegalPage
      testId="privacy"
      kickerId="privacy.kicker"
      titleId="privacy.title"
      updatedId="privacy.updated"
      summaryTitleId="privacy.summary.title"
      summary={summary}
      parts={parts}
    />
  )
}
