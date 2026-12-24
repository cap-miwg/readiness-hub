import type { ReactNode } from 'react'
export function Plain({ title, children, onRetry, action }: { title: string; children?: ReactNode; onRetry?: () => void; action?: ReactNode }) {
  return <div className="plain"><main id="main"><div role="status">{title && <h1>{title}</h1>}{children && <p className="sub">{children}</p>}</div>{(onRetry || action) && <div className="row">{onRetry && <button type="button" className="btn light" onClick={onRetry}>Try again</button>}{action}</div>}</main></div>
}
