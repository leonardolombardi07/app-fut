import { CircleAlert, Trash2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { IconButton } from './icon-button'

type ToastProps = {
  tone: 'danger' | 'removed'
  children: ReactNode
  /** Its press also closes the toast. */
  action?: { label: string; onClick: () => void }
  /** In milliseconds. It waits while pointed at or focused. */
  duration: number
  labels: { dismiss: string }
  onDismiss: () => void
  testId?: string
}

/**
 * Base register, never playful. Give it a `key` that changes with each new
 * toast, so its time starts again.
 */
export function Toast({ tone, children, action, duration, labels, onDismiss, testId }: ToastProps) {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (held) return
    const timer = window.setTimeout(onDismiss, duration)
    return function unmount() {
      window.clearTimeout(timer)
    }
  }, [held, duration, onDismiss])

  const Icon = tone === 'danger' ? CircleAlert : Trash2
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      data-testid={testId}
      className={cn(
        'pointer-events-auto flex min-h-12 w-full max-w-sm items-center gap-2 rounded-xl border-2 bg-surface py-1 pr-1 pl-3 text-text shadow-lg',
        tone === 'danger' ? 'border-danger' : 'border-border',
      )}
      onPointerEnter={() => {
        setHeld(true)
      }}
      onPointerLeave={() => {
        setHeld(false)
      }}
      onFocus={() => {
        setHeld(true)
      }}
      onBlur={() => {
        setHeld(false)
      }}
    >
      <Icon
        aria-hidden="true"
        className={cn('size-5 shrink-0', tone === 'danger' ? 'text-danger' : 'text-text-muted')}
      />
      <p className="min-w-0 flex-1 py-1 text-sm font-semibold">{children}</p>
      {action === undefined ? null : (
        <button
          type="button"
          data-testid="toast-action"
          className="min-h-11 shrink-0 rounded-lg px-3 text-sm font-semibold underline hover:bg-surface-muted"
          onClick={() => {
            action.onClick()
            onDismiss()
          }}
        >
          {action.label}
        </button>
      )}
      <IconButton label={labels.dismiss} data-testid="toast-dismiss" onClick={onDismiss}>
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  )
}
