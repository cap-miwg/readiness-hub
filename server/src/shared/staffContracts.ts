/** GET /api/orgs/:orgid/staff: who does what in one unit. */

export interface StaffPerson { capid: number; name: string; grade: string; asst: boolean }

export interface StaffPost {
  /** As eServices names it. */
  title: string
  people: StaffPerson[]
  /** A standard position for this kind of unit (CAPR 30-1) that nobody holds. */
  open: boolean
}

export interface StaffOffice {
  key: string
  name: string
  /** Who runs it. */
  lead: StaffPost
  /** The jobs under it. */
  posts: StaffPost[]
}

export interface StaffSection { key: string; name: string; leads: StaffPost[]; offices: StaffOffice[] }

export interface StaffCommittee { name: string; chair: StaffPerson[]; members: StaffPerson[] }

export interface StaffUnit { orgid: number; name: string; label: string; city: string | null; seniors: number; cadets: number; commander: StaffPerson[]; units: StaffUnit[] }

export interface StaffChart {
  commander: StaffPost
  /** Deputies and enlisted leaders who answer to the commander and head no section here. */
  command: StaffPost[]
  sections: StaffSection[]
  counts: { people: number; jobs: number; open: number }
}

export interface StaffResponse extends StaffChart {
  orgid: number
  committees: StaffCommittee[]
  /** Committees a regulation asks this kind of unit to have that eServices doesn't list. */
  missingCommittees: string[]
  /** Units directly below this one, each with its own. */
  units: StaffUnit[]
  /** Seniors here who hold no position anywhere. */
  free: StaffPerson[]
  /** Positions held by people who aren't in our member file, such as members of another wing. */
  unlisted: number
}
