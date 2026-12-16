import { abilities } from './abilities'
import { agents } from './agents'
import { address } from './address'
import { affinity } from './affinity'
import { attributeInfo } from './attribute-info'
import { board } from './board'
import { removed } from './removed'
import { championship } from './championship'
import { common } from './common'
import { create } from './create'
import { deleting } from './deleting'
import { dataTable } from './data-table'
import { deciders } from './deciders'
import { embedded } from './embedded'
import { group } from './group'
import { home } from './home'
import { hiring } from './hiring'
import { history } from './history'
import { league } from './league'
import { links } from './links'
import { matchEvents } from './match-events'
import { matchPlay } from './match-play'
import { meta } from './meta'
import { media } from './media'
import { navCards } from './nav-cards'
import { network } from './network'
import { nextMatch } from './next-match'
import { rotation } from './rotation'
import { notSent } from './not-sent'
import { pelada } from './pelada'
import { places } from './places'
import { photo } from './photo'
import { privacy } from './privacy'
import { legal } from './legal'
import { terms } from './terms'
import { retrospective } from './retrospective'
import { review } from './review'
import { signIn } from './sign-in'
import { dataReview } from './data-review'
import { playerView } from './player-view'
import { quick } from './quick'
import { ratingGuide } from './rating-guide'
import { ratingScale } from './rating-scale'
import { refusal } from './refusal'
import { session } from './session'
import { share } from './share'
import { snapshots } from './snapshots'
import { squad } from './squad'
import { stats } from './stats'
import { statsMore } from './stats-more'
import { steps } from './steps'
import { teams } from './teams'
import { teamPage } from './team-page'
import { uploads } from './uploads'
import { queue } from './queue'
import { queueBar } from './queue-bar'
import { uploadsBar } from './uploads-bar'
import { venue } from './venue'

/* ICU messages. Keys are stable identifiers; never hard-code user-facing text in components. */
export const ptBR = {
  ...abilities,
  ...agents,
  ...address,
  ...affinity,
  ...attributeInfo,
  ...removed,
  ...championship,
  ...common,
  ...create,
  ...deleting,
  ...dataTable,
  ...deciders,
  ...embedded,
  ...session,
  ...share,
  ...snapshots,
  ...group,
  ...home,
  ...hiring,
  ...history,
  ...league,
  ...links,
  ...matchEvents,
  ...matchPlay,
  ...meta,
  ...media,
  ...board,
  ...navCards,
  ...privacy,
  ...legal,
  ...terms,
  ...network,
  ...nextMatch,
  ...rotation,
  ...pelada,
  ...places,
  ...photo,
  ...playerView,
  ...retrospective,
  ...review,
  ...dataReview,
  ...quick,
  ...ratingGuide,
  ...ratingScale,
  ...refusal,
  ...squad,
  ...stats,
  ...statsMore,
  ...steps,
  ...teams,
  ...teamPage,
  ...uploads,
  ...uploadsBar,
  ...queue,
  ...queueBar,
  ...notSent,
  ...venue,
  ...signIn,
} as const
