import { useMeta } from '../api/client'
import { Section } from '../me/shared'
import { Page } from './Page'

export function HelpPage() {
  const version = useMeta().data?.appVersion
  return (
    <Page asOf={null}><div className="coat short"><div className="wrap hero wide"><div className="hero-copy"><h1>How the Hub works</h1><p className="sub">Everything here comes from eServices. The Hub reads it, checks it against CAP’s regulations, and says what’s next in plain words.</p></div></div></div>
      <>
        <Section title="Who can see what"><div className="prose"><p>Anyone signed in with a wing account can look up any member’s progress. That’s on purpose: a flight sergeant can help a new cadet, and a mentor can see where someone is stuck.</p><p>The Hub never shows members anyone’s birth date, home address, phone number or parent contacts. Its administrators see birth dates in one report, for cadets about to turn 18 or 21. It doesn’t store Social Security numbers at all.</p></div></Section>
        <Section tone="tint" title="When something looks wrong"><div className="prose"><p><b>Check the date first.</b> Each page says when its records were pulled. A test you passed last night shows up after the next load.</p><p><b>Then check eServices.</b> If eServices is wrong, your unit fixes it there and the Hub follows. If eServices is right and the Hub isn’t, use the link at the bottom of any page to say so.</p><p><b>Your note goes to the people who run this Hub.</b> It isn’t posted publicly or sent to another wing. If it would help everyone, they can pass it to the project with the names taken out.</p></div></Section>
        <Section title="Where the rules come from"><div className="prose"><ul>
          <li><b>Cadet promotions:</b> CAPR 60-1 (18 August 2025) and the CAPVA 60-100 Super Chart (May 2025)</li><li><b>Senior promotions:</b> CAPR 35-5, with its change letters</li><li><b>Education and training levels:</b> CAPR 40-1, with ICL 26-07</li><li><b>Cadet Protection:</b> CAPR 60-2 (18 August 2025)</li><li><b>Emergency services:</b> CAPR 60-3(I), CAPR 70-4 for sUAS, and the Ops Quals task lists</li><li><b>Ribbons:</b> CAPR 39-3, with ICL 21-03. The Hub adds what your record proves, such as encampments and years of service, and leaves out what your chart doesn’t allow. Each member’s page says why every ribbon is there.</li></ul>
          <p>A few things are our own judgment, not CAP rules: calling something “due soon” at 60 days, what counts as one step away, and how the squadron page picks what to say first.</p></div></Section>
        <Section tone="tint" title="Handy to know"><div className="prose"><ul><li>Press <kbd>/</kbd> anywhere to find a member.</li><li>Every member’s page prints as a one-page sit-down sheet with room for notes.</li><li>Groups and the wing open with their squadrons included. Switch that off beside the unit’s name.</li></ul></div></Section>
        <Section title="About this version"><div className="prose"><p>{version ? <>This is Readiness Hub <b>{version.replace(/^v/, '')}</b>. </> : null}Civil Air Patrol volunteers build it, and any wing can run it. <a href="https://github.com/cap-miwg/readiness-hub">See what’s new, get the code or report a problem</a>. That site is public, so leave out names and CAP IDs.</p></div></Section>
      </></Page>
  )
}
