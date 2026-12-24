import { create } from 'zustand'

/*
 * In-app replacements for window.prompt / confirm / alert. Native dialogs block
 * the render loop, can't be themed, and leak the origin ("localhost:3000 says"),
 * so nothing in the app should call them: use `ui.prompt/confirm/toast` and let
 * <UILayer /> render the result.
 */

export type ToastKind = 'info' | 'error' | 'success' | 'warn'

export interface ToastAction {
  label: string
  run: () => void
}

export interface PromptRequest {
  kind: 'prompt'
  title: string
  label?: string
  placeholder?: string
  initial?: string
  confirmLabel?: string
  resolve: (value: string | null) => void
}

export interface ConfirmRequest {
  kind: 'confirm'
  title: string
  body?: string
  confirmLabel?: string
  danger?: boolean
  resolve: (value: boolean) => void
}

export type Request = PromptRequest | ConfirmRequest

export interface Toast {
  id: number
  message: string
  kind: ToastKind
  /**
   * Set for the last stretch of the toast's life, while it animates out.
   *
   * Without it the toast was spliced out of the array the instant its timer
   * fired, so it did not leave so much as blink: one frame it was there, the
   * next it was not, and the eye reads that as a glitch rather than as
   * something finishing. It also meant a toast could vanish while being read.
   * Two-stage removal lets the exit be seen, and it costs one boolean.
   */
  leaving?: boolean
  /** One button on the toast, e.g. Undo. Pressing it runs and dismisses. */
  action?: ToastAction
}

interface UIState {
  request: Request | null
  toasts: Toast[]
  /**
   * Bumped once per quick snap. The canvas watches this and replays its shutter
   * sweep; a counter rather than a boolean so two snaps in a row each get their
   * own animation instead of the second being swallowed while the first is
   * still running.
   */
  snap: number
}

export const useUI = create<UIState>(() => ({ request: null, toasts: [], snap: 0 }))

let toastId = 0

/** How long a toast takes to leave. Kept in step with `.toast-item[data-leaving]`. */
const TOAST_EXIT_MS = 200

/** Imperative API usable from anywhere, including non-React modules. */
export const ui = {
  prompt(opts: Omit<PromptRequest, 'kind' | 'resolve'>): Promise<string | null> {
    return new Promise((resolve) => {
      useUI.setState({ request: { kind: 'prompt', ...opts, resolve } })
    })
  },
  confirm(opts: Omit<ConfirmRequest, 'kind' | 'resolve'>): Promise<boolean> {
    return new Promise((resolve) => {
      useUI.setState({ request: { kind: 'confirm', ...opts, resolve } })
    })
  },
  toast(
    message: string,
    kind: ToastKind = 'info',
    opts: { action?: ToastAction; duration?: number } = {},
  ): void {
    ui.show(message, kind, opts)
  },
  /** Same as `toast`, but hands back the id so the caller can dismiss it early. */
  show(message: string, kind: ToastKind = 'info', opts: { action?: ToastAction; duration?: number } = {}): number {
    const id = ++toastId
    useUI.setState((s) => ({ toasts: [...s.toasts, { id, message, kind, action: opts.action }] }))
    /*
     * The dwell is measured to the *start* of the exit, not to the removal, so
     * an error still gets its full six seconds of being readable and the
     * animation is not taken out of that budget. A toast with a button stays
     * longer: it is asking for a decision, not just reporting.
     */
    const dwell = opts.duration ?? (kind === 'error' ? 6000 : opts.action ? 8000 : 3500)
    setTimeout(() => ui.dismiss(id), dwell)
    return id
  },
  /** Start a toast's exit now. Safe to call on one that is already gone. */
  dismiss(id: number) {
    const t = useUI.getState().toasts.find((x) => x.id === id)
    if (!t || t.leaving) return
    useUI.setState((s) => ({
      toasts: s.toasts.map((x) => (x.id === id ? { ...x, leaving: true } : x)),
    }))
    setTimeout(
      () => useUI.setState((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
      TOAST_EXIT_MS,
    )
  },
  error(message: string) {
    ui.toast(message, 'error')
  },
  /** Play the capture sweep over whatever is currently framed. */
  snap() {
    useUI.setState((s) => ({ snap: s.snap + 1 }))
  },
}

/** Settle the open request and close it. */
export function closeRequest(request: Request, value: string | null | boolean) {
  useUI.setState({ request: null })
  if (request.kind === 'prompt') request.resolve(value as string | null)
  else request.resolve(value as boolean)
}
