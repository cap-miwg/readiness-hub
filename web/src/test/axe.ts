/*
 * Accessibility assertions on axe-core, as a small adapter instead of a matcher
 * package: the matcher libraries lag behind vitest majors and drag in their own
 * type augmentation. This is ~40 lines we own.
 *
 *   const { container } = render(<Card title="Unit">...</Card>)
 *   await expectNoA11yViolations(container)
 *
 * Component mode (default) disables the rules that only make sense for a whole
 * page (landmarks, heading order, skip links) and color-contrast, which axe
 * cannot compute in jsdom (no layout, no real rendering). Page mode keeps the
 * landmark rules on AND runs against the document root rather than the
 * container: `region`, `landmark-one-main`, `page-has-heading-one`, `bypass`,
 * `html-has-lang` and `document-title` select `html:not(html *)`, so scoped to
 * a container they silently never evaluate (a landmark-less page passed).
 * `resultTypes: ['violations']` hides jsdom's geometry-driven `incomplete`s.
 */
import axe, { type AxeResults, type Result, type RunOptions } from 'axe-core'
import { expect } from 'vitest'

const JSDOM_CANNOT: readonly string[] = ['color-contrast']
const PAGE_ONLY: readonly string[] = [
  'region',
  'bypass',
  'landmark-one-main',
  'page-has-heading-one',
  'heading-order',
]

export interface A11yOptions {
  /** Keep the landmark/heading rules on (rendering a whole page). */
  pageLevel?: boolean
  /** Additional axe rule ids to switch off for this check, with a reason in the test. */
  disableRules?: readonly string[]
}

export async function runAxe(container: Element, opts: A11yOptions = {}): Promise<AxeResults> {
  const disabled = new Set<string>([
    ...JSDOM_CANNOT,
    ...(opts.pageLevel ? [] : PAGE_ONLY),
    ...(opts.disableRules ?? []),
  ])
  const rules: NonNullable<RunOptions['rules']> = {}
  for (const id of disabled) rules[id] = { enabled: false }
  const context = opts.pageLevel ? container.ownerDocument.documentElement : container
  return axe.run(context, { rules, resultTypes: ['violations'] })
}

function describeViolation(v: Result): string {
  const nodes = v.nodes
    .slice(0, 3)
    .map(n => `    ${n.target.join(' ')}\n      ${n.failureSummary?.replace(/\n/g, '\n      ') ?? ''}`)
    .join('\n')
  return `  [${v.impact ?? 'n/a'}] ${v.id}: ${v.help}\n  ${v.helpUrl}\n${nodes}`
}

export function formatViolations(results: AxeResults): string {
  if (results.violations.length === 0) return 'no accessibility violations'
  return `${results.violations.length} accessibility violation(s):\n${results.violations
    .map(describeViolation)
    .join('\n\n')}`
}

export async function expectNoA11yViolations(container: Element, opts?: A11yOptions): Promise<void> {
  const results = await runAxe(container, opts)
  expect(results.violations, formatViolations(results)).toEqual([])
}
