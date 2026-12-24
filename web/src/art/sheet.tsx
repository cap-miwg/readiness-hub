/** Development contact sheet for the insignia and ribbons (art.html). Not in the build. */
import { createRoot } from 'react-dom/client'
import { Aircraft } from './Aircraft'
import { Insignia, gradeWords } from './Insignia'
import { ArtDefs, Ribbon } from './Ribbon'
import { RIBBON_ART } from './ribbons'

const G = ['C/Amn', 'C/A1C', 'C/SrA', 'C/SSgt', 'C/TSgt', 'C/MSgt', 'C/SMSgt', 'C/CMSgt', 'C/2d Lt', 'C/1st Lt', 'C/Capt', 'C/Maj', 'C/Lt Col', 'C/Col', 'SSgt', 'TSgt', 'MSgt', 'SMSgt', 'CMSgt', 'FO', 'TFO', 'SFO', 'SM', '2d Lt', '1st Lt', 'Capt', 'Maj', 'Lt Col', 'Col']
createRoot(document.getElementById('root')!).render(<>
  <ArtDefs />
  <style>{'.insignia{height:120px;max-width:130px}.ribbon{width:120px;display:block}'}</style>
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18 }}>{G.map(g => <div key={g} style={{ width: 130, textAlign: 'center' }}><Insignia grade={g} /><div>{gradeWords(g)}</div></div>)}</div>
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 20 }}>{Object.keys(RIBBON_ART).map(id => <div key={id} style={{ width: 120, fontSize: 12 }}><Ribbon id={id} label={id} devices={id === 'encampment' ? ['silver-clasp', 'bronze-clasp', 'bronze-clasp'] : id === 'leadership' ? ['silver-star', 'silver-star', 'bronze-star'] : id === 'red-service' ? ['25'] : []} />{id}</div>)}</div>
  <svg viewBox="0 0 700 220" style={{ width: 900, background: '#4f93dd', marginTop: 16 }}><Aircraft x={300} y={110} width={480} angle={0} /></svg>
</>)
