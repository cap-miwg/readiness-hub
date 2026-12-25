import { useRef, useState, type DragEvent } from 'react'
import { ShieldCheck } from 'lucide-react'
import type { FoundMember } from '@shared/boardContracts'
import { apiFetch } from '../src/api/client'
import { Aircraft } from '../src/art/Aircraft'
import { gradeWords, Insignia } from '../src/art/Insignia'
import { ArtDefs } from '../src/art/Ribbon'
import { unitName } from '../src/lib'
import { Clouds } from '../src/me/Climb'
import { be, load } from './bridge'

const REPO = 'https://github.com/cap-miwg/readiness-hub'
export interface Begin { demo: boolean; path: string }

/** Pick made-up people or your own file, then pick who to be. */
export function Start({ onBegin }: { onBegin: (b: Begin) => void }) {
  const [step, setStep] = useState<string | null>(null), [error, setError] = useState(''), [data, setData] = useState<{ demo: boolean; anchor: number } | null>(null), [over, setOver] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const go = async (f: File | null) => {
    setError(''); setStep('Getting ready')
    try {
      if (f && !/\.zip$/i.test(f.name)) throw new Error('Choose the CAPWATCH ZIP itself, not a file from inside it.')
      const { anchor } = await load(f ? new Uint8Array(await f.arrayBuffer()) : null, setStep)
      setData({ demo: f === null, anchor })
    } catch (e) { setError(plainly(e instanceof Error ? e.message : '')) }
    setStep(null)
  }
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && step === null) void go(f) }
  return (
    <div className="sky signin trystart" onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}><ArtDefs />
      <svg className="backdrop" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden><Clouds W={1440} H={900} /><path d="M-20 800Q500 760 1010 420" fill="none" stroke="#fff" strokeWidth="6" strokeDasharray="2 13" strokeLinecap="round" /><Aircraft x={1090} y={350} width={400} angle={-20} /></svg>
      <main className="wrap" id="main">
        <span className="logo-words">Civil Air Patrol</span>
        {data ? <Who data={data} onBegin={onBegin} /> : (
          <>
            <h1>Try the Readiness Hub</h1>
            <p className="sub">See where you stand, what comes next, and how to help the person beside you. This is the whole Hub, running in your browser.</p>
            {step === null ? (
              <div className="row trychoices">
                <button type="button" className="btn big" onClick={() => void go(null)}>Look around a made-up wing</button>
                <button type="button" className={over ? 'btn light over' : 'btn light'} onClick={() => file.current?.click()}>Use my CAPWATCH file</button>
                <input ref={file} type="file" accept=".zip" className="vh" aria-label="CAPWATCH ZIP file" tabIndex={-1} onChange={e => { const f = e.target.files?.[0]; if (f) void go(f); e.target.value = '' }} />
              </div>
            ) : <p className="note" role="status"><b>{step}…</b><br />A whole wing takes 10 to 30 seconds. Keep this tab open.</p>}
            {error && <p className="note" role="alert">{error}</p>}
            <p className="promise"><ShieldCheck size={26} aria-hidden /><span><b>Your file never leaves this computer.</b> The page is blocked from contacting any other server, and closing the tab erases everything.</span></p>
            <p className="tryfine">To get a CAPWATCH file: eServices, Administration, CAPWATCH Text Files Download. It holds birth dates and parent contacts, so delete the ZIP when you’re done. <a href={REPO}>Set it up for your unit</a></p>
          </>
        )}
      </main>
    </div>
  )
}

function plainly(m: string): string {
  if (/required tables failed/.test(m)) return `That ZIP isn’t a full CAPWATCH download. ${m.replace(/^.*failed: /, 'It’s missing: ')}.`
  if (/zip|invalid|corrupt/i.test(m)) return 'That file couldn’t be opened as a ZIP. Download it from eServices again and try once more.'
  return m || 'That didn’t load. Reload the page and try again.'
}

function Who({ data, onBegin }: { data: { demo: boolean; anchor: number }; onBegin: (b: Begin) => void }) {
  const [q, setQ] = useState(''), [found, setFound] = useState<FoundMember[]>([])
  const pick = async (capid: number) => { await be(capid); onBegin({ demo: data.demo, path: '/' }) }
  const look = async (v: string) => { setQ(v); setFound(v.trim().length > 1 ? (await apiFetch<FoundMember[]>(`/api/find?q=${encodeURIComponent(v.trim())}`)).slice(0, 5) : []) }
  const sample = async (kind: 'cadet' | 'senior') => {
    const b = await apiFetch<{ members: { capid: number; kind: string; duty: string | null; due: unknown[]; cadet?: { step: number; todo: string[]; timeMet: boolean }; senior?: { level: number; tracks: { rating: string; ready: string | null }[] } }[] }>(`/api/board/${data.anchor}?sub=1`)
    const best = b.members.filter(m => m.kind === kind).map(m => ({ m, s: m.cadet ? (m.cadet.step >= 4 && m.cadet.step < 15 ? 4 : 0) + (m.cadet.todo.length === 0 && m.cadet.timeMet ? 6 : m.cadet.todo.length === 1 ? 3 : 0) + (m.cadet.timeMet ? 1 : 0) : (m.senior?.level ?? 0) + (m.senior?.tracks.some(t => t.ready !== null) ? 6 : m.senior?.tracks.some(t => t.rating !== 'MASTER') ? 3 : 0) + (m.duty ? 2 : 0) + (m.due.length > 0 ? 1 : 0) })).sort((a, z) => z.s - a.s)[0]
    if (best) await pick(best.m.capid)
  }
  return (
    <>
      <h1>{data.demo ? 'Who would you like to be?' : 'Which one is you?'}</h1>
      <p className="sub">{data.demo ? 'Everyone in this wing is made up.' : 'Your records are loaded. Find yourself to open your own page.'}</p>
      <div className="row trychoices">
        {data.demo && <><button type="button" className="btn big" onClick={() => void sample('cadet')}>A cadet</button><button type="button" className="btn big" onClick={() => void sample('senior')}>A senior member</button></>}
        {!data.demo && <div className="tryfind"><label htmlFor="who">Name or CAP ID</label><input id="who" autoFocus autoComplete="off" value={q} onChange={e => void look(e.target.value)} />
          {found.length > 0 && <ul>{found.map(m => <li key={m.capid}><button type="button" onClick={() => void pick(m.capid)}><Insignia grade={m.grade} /><span><b>{gradeWords(m.grade)} {m.name}</b>{unitName(m.unit)}</span></button></li>)}</ul>}</div>}
        <button type="button" className="btn light" onClick={() => onBegin({ demo: data.demo, path: `/unit/${data.anchor}` })}>{data.demo ? 'A commander looking at the wing' : 'Skip to the whole unit'}</button>
      </div>
    </>
  )
}

export function Strip({ demo }: { demo: boolean }) {
  return <aside className="trystrip" aria-label="About this try-it page"><p><b>{demo ? 'Everyone here is made up.' : 'Your file stays in this tab.'}</b> {demo ? 'This is the try-it page.' : 'Closing it erases everything.'}</p><p><button type="button" className="link" onClick={() => window.location.assign(import.meta.env.BASE_URL)}>Start over</button> <a href={REPO}>Set it up for your unit</a></p></aside>
}
