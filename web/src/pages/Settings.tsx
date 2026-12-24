import { useState } from 'react'
import { Check, Monitor, RotateCcw } from 'lucide-react'
import { Button, PageHeader, Panel } from '../components/ui'
import { saveAppearance, useAppearance, type Appearance } from '../lib/appearance'

export default function Settings() {
  const appearance = useAppearance()
  const [notice, setNotice] = useState('Changes apply immediately and are saved in this browser.')
  const [failed, setFailed] = useState(false)
  const update = (patch: Partial<Appearance>) => {
    const saved = saveAppearance({ ...appearance, ...patch })
    setFailed(!saved)
    setNotice(saved ? 'Saved in this browser.' : 'Your browser could not save this preference. Check its storage settings and try again.')
  }
  const resetSections = () => {
    try {
      const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
      for (const key of keys) if (key?.startsWith('rh.section.')) localStorage.removeItem(key)
      setFailed(false)
      setNotice('Section layout reset. Your next unit view will use the default layout.')
    } catch { setFailed(true); setNotice('Could not reset the layout. Check your browser storage settings and try again.') }
  }
  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title="Preferences" subtitle="Make the Hub comfortable for the way you work." />
      <Panel>
        <fieldset>
          <legend className="font-display text-xl font-semibold text-ink">Table spacing</legend>
          <p className="mt-1 text-sm text-ink2">Choose how much space separates roster and report rows.</p>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(['comfortable', 'compact'] as const).map(density => (
              <label key={density} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-4 ${appearance.density === density ? 'border-symbol bg-sunken' : 'border-hairline bg-paper'}`}>
                <input className="mt-1 h-4 w-4 accent-symbol" type="radio" name="density" value={density} checked={appearance.density === density} onChange={() => update({ density })} />
                <span className="min-w-0 flex-1"><span aria-hidden className={`mb-3 flex flex-col rounded border border-hairline bg-paper px-3 ${density === 'comfortable' ? 'gap-3 py-3' : 'gap-1.5 py-2'}`}>
                  {[0, 1, 2].map(row => <span key={row} className="flex items-center gap-3"><span className="h-1 w-12 rounded bg-hairline" /><span className="h-1 flex-1 rounded bg-hairline" /></span>)}
                </span><span className="block text-sm font-semibold text-ink">{density === 'comfortable' ? 'Comfortable' : 'Compact'}</span>
                  <span className="mt-1 block text-sm text-ink2">{density === 'comfortable' ? 'More room to read and scan.' : 'More rows visible at a glance.'}</span></span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-6 border-t border-hairline pt-5">
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-6">
            <span><span className="block font-display text-xl font-semibold">Reduce motion</span><span className="mt-1 block text-sm text-ink2">Limit transitions and attention animations. Your device’s reduced-motion setting is always respected.</span></span>
            <input aria-label="Reduce motion" className="h-5 w-5 shrink-0 accent-symbol" type="checkbox" checked={appearance.motion === 'reduce'} onChange={e => update({ motion: e.target.checked ? 'reduce' : 'automatic' })} />
          </label>
        </div>
      </Panel>
      <Panel>
        <h2 className="font-display text-xl font-semibold">Start with a clean layout</h2>
        <p className="mt-1 max-w-prose text-sm text-ink2">Reset the sections you expanded or collapsed. Your unit selection and member records are unaffected.</p>
        <Button variant="secondary" className="mt-4" onClick={resetSections}><RotateCcw className="h-4 w-4" aria-hidden />Reset section layout</Button>
      </Panel>
      <p role={failed ? 'alert' : 'status'} className="flex items-center gap-2 text-sm text-ink2">
        {failed ? <Monitor className="h-4 w-4 shrink-0" aria-hidden /> : <Check className="h-4 w-4 shrink-0" aria-hidden />}{notice}
      </p>
    </div>
  )
}
