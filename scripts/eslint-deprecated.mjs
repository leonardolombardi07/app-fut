/*
 * The deprecated mark (C30.7). Something older builds still send or read is
 * kept, marked `@deprecated Remove after YYYY-MM-DD: <why it stays>`: the day
 * after which no build that uses it can reach the API (the release that
 * stopped using it, plus the outbox's 30 days). The web app may not use a
 * marked thing (`@typescript-eslint/no-deprecated`); the API, the rules and
 * the mock still accept it until that day.
 *
 * `mark`: every `@deprecated` names its day in that form.
 * `overdue`: a mark whose day has passed (a warning: the code is due to go,
 * and a check never fails on the calendar alone).
 */

const form = /@deprecated\s+Remove after (\d{4}-\d{2}-\d{2}):\s+\S/

function marks(context) {
  return context.sourceCode
    .getAllComments()
    .filter((comment) => comment.type === 'Block' && comment.value.includes('@deprecated'))
}

const mark = {
  meta: {
    type: 'problem',
    docs: { description: 'A @deprecated mark names the day after which it is removed' },
    messages: {
      form: 'Write the mark as `@deprecated Remove after YYYY-MM-DD: <why it stays>` (scripts/eslint-deprecated.mjs).',
    },
    schema: [],
  },
  create(context) {
    return {
      Program() {
        for (const comment of marks(context)) {
          const found = form.exec(comment.value)
          if (found === null || Number.isNaN(Date.parse(found[1]))) {
            context.report({ loc: comment.loc, messageId: 'form' })
          }
        }
      },
    }
  },
}

const overdue = {
  meta: {
    type: 'suggestion',
    docs: { description: 'A @deprecated mark whose removal day has passed' },
    messages: { due: 'Past {{day}}: no build that uses this can reach the API any more. Remove it.' },
    schema: [],
  },
  create(context) {
    const today = new Date().toISOString().slice(0, 10)
    return {
      Program() {
        for (const comment of marks(context)) {
          const found = form.exec(comment.value)
          if (found !== null && found[1] < today) {
            context.report({ loc: comment.loc, messageId: 'due', data: { day: found[1] } })
          }
        }
      },
    }
  },
}

export const deprecatedPlugin = { rules: { mark, overdue } }
