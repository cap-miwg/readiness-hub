import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, useMe } from '../api/client'
import { CREDO } from '../words'
import { RecordDate } from '../me/shared'

export function Footer({ asOf }: { asOf: string | null }) {
  const me = useMe()
  const [ask, setAsk] = useState(false)
  const out = async () => { await apiFetch('/auth/logout', { method: 'POST', skipAuthRedirect: true }); window.location.assign(import.meta.env.BASE_URL === '/' ? '/login' : import.meta.env.BASE_URL) }
  return (
    <footer className="foot">
      <div className="wrap">
        <RecordDate asOf={asOf} />
        <p>{CREDO}</p>
        <div className="foot-links">
          <Link to="/help">How the Hub works</Link>
          <button type="button" className="link" onClick={() => setAsk(true)}>Tell us what’s wrong or missing</button>
          {me.data && <button type="button" className="link" onClick={() => void out()}>Sign out</button>}
        </div>
      </div>
      {ask && <Feedback onClose={() => setAsk(false)} />}
    </footer>
  )
}

function Feedback({ onClose }: { onClose: () => void }) {
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle')
  const [error, setError] = useState('')
  const send = async (f: FormData) => {
    setState('busy'); setError('')
    try {
      await apiFetch('/api/feedback', { method: 'POST', body: { category: f.get('category'), title: String(f.get('title')), body: `${String(f.get('body'))}\n\nPage: ${window.location.pathname.replace(/\/m\/\d+/, '/m/(a member)')}` } })
      setState('sent')
    } catch (e) { setState('idle'); setError(e instanceof Error ? e.message : 'That didn’t send. Try again.') }
  }
  return (
    <dialog className="sheet" ref={d => { if (d && !d.open) d.showModal() }} onClose={onClose} aria-labelledby="fb-h">
      {state === 'sent' ? <><h2 id="fb-h">Got it. Thank you.</h2><p>It’s with the people who run this Hub now.</p><button type="button" className="btn" onClick={onClose}>Close</button></> : (
        <form onSubmit={e => { e.preventDefault(); void send(new FormData(e.currentTarget)) }}>
          <h2 id="fb-h">What should we fix or add?</h2>
          <label htmlFor="fb-c">It’s about</label>
          <select id="fb-c" name="category" defaultValue="bug"><option value="bug">Something that’s wrong or doesn’t work</option><option value="feature">An idea</option><option value="question">A question</option></select>
          <label htmlFor="fb-t">In a few words</label><input id="fb-t" name="title" required maxLength={120} />
          <label htmlFor="fb-b">What happened, or what would help?</label><textarea id="fb-b" name="body" required rows={5} maxLength={4000} />
          <p className="hint">This goes to the people who run this Hub, with your name so they can reply. It isn’t posted publicly. You don’t need to name anyone: say which page, and what looked wrong.</p>
          {error && <p role="alert" className="err">{error}</p>}
          <div className="row"><button className="btn" disabled={state === 'busy'}>{state === 'busy' ? 'Sending…' : 'Send'}</button><button type="button" className="btn quiet" onClick={onClose}>Cancel</button></div>
        </form>
      )}
    </dialog>
  )
}
