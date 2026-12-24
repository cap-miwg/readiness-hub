import type { ReactNode } from 'react'
import { Footer } from './Footer'

/** One main landmark that starts with the headline, footer. Every page sits in this. */
export function Page({ kind = '', asOf, after, children }: { kind?: string; asOf: string | null; after?: ReactNode; children: ReactNode }) {
  return <div className={`page ${kind}`}><main id="main">{children}</main><Footer asOf={asOf} />{after}</div>
}
