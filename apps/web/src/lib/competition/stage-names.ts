import { type StageNames } from '@repo/domain'
import { useMemo } from 'react'
import { useIntl } from 'react-intl'

/** The names a championship's stages get, in the organizer's language. */
export function useStageNames(): StageNames {
  const intl = useIntl()
  return useMemo(
    () => ({
      league: intl.formatMessage({ id: 'stage.league' }),
      groups: intl.formatMessage({ id: 'stage.groups' }),
      knockout: intl.formatMessage({ id: 'stage.knockout' }),
      playoff: intl.formatMessage({ id: 'stage.playoff' }),
      final: intl.formatMessage({ id: 'stage.final' }),
      swiss: intl.formatMessage({ id: 'stage.swiss' }),
      doubleElimination: intl.formatMessage({ id: 'stage.doubleElimination' }),
    }),
    [intl],
  )
}
