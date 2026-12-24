import type { ReactNode } from 'react'
export function Plain({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="plain"><main id="main" role="status">{title && <h1>{title}</h1>}{children && <p className="sub">{children}</p>}</main></div>
}
