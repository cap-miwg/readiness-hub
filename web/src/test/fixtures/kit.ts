/*
 * Area A fixtures: sample data for the kit component tests in
 * src/components/ui.*.test.tsx. The kit components never fetch, so there are
 * no request handlers here; `handlers` is exported empty to keep the
 * per-area module shape (TEST_PLAN.md ground rule 1) uniform.
 *
 * Names are fictional. Rows include one null rank and one null date so the
 * DataTable "null sorts last both ways" contract can be asserted.
 */
import type { RequestHandler } from 'msw'
import type { Column, FilterOption, TabDef } from '../../components/ui'

export const handlers: RequestHandler[] = []

export interface Person {
  capid: number
  nameLast: string
  nameFirst: string
  unit: string
  /** 1 = lowest; null = not rated. */
  rank: number | null
  /** ISO date or null when unknown. */
  joined: string | null
}

export const people: readonly Person[] = [
  { capid: 100001, nameLast: 'Doe', nameFirst: 'Jane', unit: 'MI-063', rank: 3, joined: '2021-03-01' },
  { capid: 100002, nameLast: 'Roe', nameFirst: 'Eric', unit: 'MI-001', rank: 1, joined: '2019-07-15' },
  { capid: 100003, nameLast: 'Poe', nameFirst: 'Ana', unit: 'MI-490', rank: null, joined: null },
  { capid: 100004, nameLast: 'Voe', nameFirst: 'Sam', unit: 'MI-063', rank: 2, joined: '2020-01-10' },
]

export const fullName = (p: Person): string => `${p.nameLast}, ${p.nameFirst}`

/**
 * Columns for the DataTable tests. `sortable: false` leaves the header free of
 * buttons so the first Tab lands on the first row's drill-down control.
 */
export function personColumns({ sortable = true }: { sortable?: boolean } = {}): Column<Person>[] {
  return [
    { key: 'name', header: 'Name', render: fullName },
    { key: 'unit', header: 'Unit', render: p => p.unit },
    {
      key: 'rank',
      header: 'Rank',
      numeric: true,
      render: p => (p.rank === null ? '-' : String(p.rank)),
      sortValue: sortable ? p => p.rank : undefined,
    },
    {
      key: 'joined',
      header: 'Joined',
      render: p => p.joined ?? '-',
      sortValue: sortable ? p => (p.joined ? new Date(`${p.joined}T00:00:00`) : null) : undefined,
    },
  ]
}

export const rankOptions: readonly FilterOption[] = [
  { value: 'officer', label: 'Officer', count: 12 },
  { value: 'nco', label: 'NCO', count: 4 },
  { value: 'airman', label: 'Airman', count: 9 },
]

/** More than eight options, so FilterMenu shows its search field by default. */
export const manyOptions: readonly FilterOption[] = [
  'Aerospace',
  'Cadet Programs',
  'Communications',
  'Emergency Services',
  'Finance',
  'Information Technology',
  'Logistics',
  'Personnel',
  'Public Affairs',
  'Safety',
].map(label => ({ value: label.toLowerCase().replace(/\s+/g, '-'), label }))

export const tabs: readonly TabDef[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'expirations', label: 'Expirations' },
  { id: 'insights', label: 'Insights' },
]
