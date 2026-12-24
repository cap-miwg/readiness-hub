/**
 * CAP ribbon stripes, left to right, as [color, width] with widths in percent.
 * Widths measured from the ribbon art in CAPR 39-3 Attachment 3; shades from
 * the National Headquarters Cadet Guide chart where it shows the ribbon, so
 * they read as cloth and not as screen primaries.
 */
const W = '#fbfbf8', R = '#c4302c', DR = '#a52c3b', N = '#1a2a5e', B = '#2c4fa8', K = '#1e1e22', O = '#e3994f', Y = '#f3df4c', P = '#7a3f97', G = '#17784a', LG = '#46b35e', C = '#8fd2ea', S = '#8f9196', RB = '#3b7fc4', T = '#1c7a7a'
type Stripe = readonly [string, number]
const mirror = (half: Stripe[], center: Stripe): Stripe[] => [...half, center, ...[...half].reverse()]

export const RIBBON_ART: Record<string, readonly Stripe[]> = {
  // Decorations
  afoea: mirror([[N, 8], [W, 6], [R, 28], [W, 5]], [N, 6]),
  'silver-valor': mirror([[R, 10], [W, 8], [B, 6], [W, 6], [B, 6], [W, 8]], [R, 12]),
  'bronze-valor': mirror([[R, 10], [W, 8], [B, 6], [W, 6], [B, 6], [W, 8]], [R, 12]),
  dsm: mirror([[W, 8], [R, 8], [W, 8], [N, 8], [Y, 4]], [B, 28]),
  esa: mirror([[W, 8], [R, 8], [W, 8], [N, 8], [Y, 4]], [W, 28]),
  msa: mirror([[W, 8], [R, 8], [W, 8], [N, 8], [Y, 4]], [R, 28]),
  cca: mirror([[W, 9], [O, 9], [R, 9], [O, 18]], [W, 10]),
  achievement: mirror([['#b9b27f', 20], [N, 16]], [RB, 28]),
  lifesaving: mirror([[R, 11], [Y, 5], [R, 5], [W, 5]], [R, 48]),
  ncuc: mirror([[N, 8], [Y, 32]], [N, 20]),
  'unit-citation': [[G, 100]],
  // Senior program
  wilson: [[W, 8], [O, 30], [W, 8], [N, 8], [W, 8], [N, 30], [W, 8]],
  garber: mirror([[B, 19], [W, 4], [R, 4], [W, 4]], [C, 38]),
  loening: [[R, 38], [Y, 8], [R, 8], [K, 8], [R, 38]],
  leadership: [[P, 50], [W, 50]],
  membership: [[K, 22], [W, 5], [K, 10], [W, 26], [R, 10], [W, 5], [R, 22]],
  crossfield: mirror([[T, 19], [S, 5]], [K, 52]),
  yeager: mirror([[R, 27], [W, 5], [B, 15]], [S, 6]),
  // Cadet program
  spaatz: mirror([[R, 11], [W, 5], [R, 5], [W, 5]], [R, 48]),
  eaker: mirror([[B, 10], [R, 6], [B, 3], [W, 4], [B, 3], [R, 7]], [B, 34]),
  earhart: [[W, 26], [R, 6], [W, 15], [RB, 6], [W, 15], [R, 6], [W, 26]],
  mitchell: mirror([[O, 37], [W, 5]], [O, 16]),
  armstrong: mirror([[RB, 11], [W, 5], [R, 5], [W, 5]], [K, 48]),
  goddard: mirror([[K, 11], [W, 5], [R, 5], [W, 5]], [B, 48]),
  doolittle: mirror([[O, 11], [W, 5], [O, 5], [W, 5]], [O, 48]),
  lindbergh: mirror([[Y, 16], [K, 10]], [Y, 48]),
  rickenbacker: mirror([[W, 16], [Y, 10]], [W, 48]),
  wright: mirror([[LG, 11], [W, 5], [G, 5], [W, 5]], [LG, 48]),
  feik: mirror([[Y, 6], [RB, 34]], [O, 20]),
  arnold: mirror([[R, 14], [W, 12]], [RB, 48]),
  curry: mirror([['#a8508c', 16], [W, 5]], ['#a8508c', 58]),
  afa: [[C, 100]],
  afsa: mirror([[N, 14], [S, 12]], [N, 48]),
  'vfw-officer': mirror([[W, 14], ['#6cb4e2', 12]], [W, 48]),
  'vfw-nco': mirror([['#6cb4e2', 14], [W, 12]], ['#6cb4e2', 48]),
  // Service and activity
  'command-service': mirror([[W, 9], [R, 5], [W, 5], [B, 5], [W, 9]], [B, 34]),
  crisis: mirror([['#6f3796', 11], [W, 6], ['#b01c1c', 13], [Y, 6], [W, 10]], [N, 8]),
  'red-service': mirror([[W, 9], [DR, 5], [W, 5], [N, 5], [W, 9]], [DR, 34]),
  find: mirror([[W, 8], [N, 19], [W, 5], [DR, 5], [W, 5]], [N, 16]),
  sar: [[B, 100]],
  counterdrug: mirror([[G, 14], [W, 12]], [G, 48]),
  disaster: mirror([[W, 11], [R, 10], [W, 5]], [B, 48]),
  homeland: mirror([[R, 10], [RB, 4], [R, 18], [G, 5], [Y, 9]], [G, 8]),
  'orientation-pilot': mirror([[C, 14], [W, 12]], [B, 48]),
  community: mirror([[W, 9], [B, 5], [W, 5], [R, 5], [W, 9]], [B, 34]),
  iace: [['#b84439', 100]],
  ncc: mirror([[RB, 5], [C, 3], [RB, 3], [C, 3], [RB, 3], [C, 3], [RB, 6], [W, 7]], [RB, 34]),
  'color-guard': mirror([[G, 5], [LG, 3], [G, 3], [LG, 3], [G, 3], [LG, 3], [G, 6], [W, 7]], [G, 34]),
  cac: [[W, 100]],
  csa: mirror([['#6a4f9c', 15], ['#7bb3e0', 14], ['#6a4f9c', 14]], ['#7bb3e0', 14]),
  encampment: mirror([['#151a2c', 26], [W, 7]], [DR, 34]),
  'senior-recruiter': mirror([[R, 11], [C, 11], [R, 11], [C, 11]], [R, 12]),
  'cadet-recruiter': mirror([[C, 33]], ['#bd4236', 34]),
}
/** The AFA ribbon carries letters. */
export const RIBBON_TEXT: Record<string, { text: string; color: string }> = { afa: { text: 'AFA', color: '#a9402f' } }
