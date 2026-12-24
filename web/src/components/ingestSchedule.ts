import type { Meta } from '../api/client'
import { humanizeCron } from '../features/home/format'

export function ingestScheduleLabel(meta: Meta): string {
  if (!meta.ingestSchedule) return 'Manual ingest only'
  const schedule = humanizeCron(meta.ingestSchedule) ?? `Schedule: ${meta.ingestSchedule}`
  return `${schedule} (${meta.ingestTimezone || 'server time'})`
}
