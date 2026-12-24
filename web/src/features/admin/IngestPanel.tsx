import { useState } from 'react'
import { CloudDownload, FileArchive, FileSpreadsheet, Upload } from 'lucide-react'
import type { IngestResponse } from '@shared/contracts'
import type { ApiError } from '../../api/client'
import {
  Badge,
  Banner,
  Button,
  Card,
  DataTable,
  ProgressBar,
  Spinner,
  VerdictMark,
  type Column,
} from '../../components/ui'
import { useFetchNow, useUploadAdoption, useUploadZip } from './adminApi'

const FILE_INPUT =
  'block w-full text-sm text-ink2 file:mr-3 file:rounded-md file:border-0 file:bg-gray20 file:px-3 file:py-2.5 file:text-sm file:font-medium file:text-ink hover:file:bg-symbol-20'

const FILE_COLUMNS: Column<IngestResponse['fileStats'][number]>[] = [
  { key: 'file', header: 'File', render: r => <span className="font-mono text-xs">{r.file}</span> },
  { key: 'table', header: 'Table', render: r => <span className="font-mono text-xs">{r.table}</span> },
  { key: 'rows', header: 'Rows', numeric: true, render: r => r.rows.toLocaleString(), sortValue: r => r.rows },
  {
    key: 'rejects',
    header: 'Rejects',
    numeric: true,
    render: r =>
      r.rejects > 0 ? <VerdictMark kind="action" label={r.rejects.toLocaleString()} /> : '0',
    sortValue: r => r.rejects,
  },
  {
    key: 'dropped',
    header: 'Dropped columns',
    render: r =>
      r.droppedColumns.length > 0 ? (
        <VerdictMark
          kind="watch"
          label={<span className="font-mono text-xs">{r.droppedColumns.join(', ')}</span>}
        />
      ) : (
        <span className="text-muted">none</span>
      ),
  },
]

export function IngestResultSummary({ result }: { result: IngestResponse }) {
  return (
    <div className="space-y-3" data-testid="ingest-result">
      {result.ok ? (
        <Banner kind="info">
          <span className="flex flex-wrap items-center gap-2">
            Ingest run {result.runId ?? '?'} succeeded.
            {result.downloadDate && <Badge tone="blue">extract {result.downloadDate.slice(0, 10)}</Badge>}
            {result.anchorOrgid !== null && <Badge tone="slate">anchor org {result.anchorOrgid}</Badge>}
          </span>
        </Banner>
      ) : (
        <Banner kind="error">
          Ingest run {result.runId ?? '(no run recorded)'} failed:{' '}
          {result.error ?? 'no error message returned'}
        </Banner>
      )}
      {result.fileStats.length > 0 && (
        <DataTable
          variant="plain"
          columns={FILE_COLUMNS}
          rows={result.fileStats}
          rowKey={r => r.file}
          mobileCard={file => (
            <div className="space-y-2" data-testid={`ingest-file-${file.file}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="min-w-0 break-all font-mono text-sm font-semibold text-ink">{file.file}</p>
                {file.rejects > 0
                  ? <VerdictMark kind="action" label="Has rejected rows" />
                  : <span className="text-xs text-ink2">No rejected rows</span>}
              </div>
              <p className="break-all text-xs text-ink2">Table: <span className="font-mono">{file.table}</span></p>
              <dl className="tnum flex flex-wrap gap-x-5 gap-y-1 text-sm">
                <div className="flex gap-2"><dt className="text-ink2">Rows</dt><dd className="font-semibold text-ink">{file.rows.toLocaleString()}</dd></div>
                <div className="flex gap-2"><dt className="text-ink2">Rejected</dt><dd className="font-semibold text-ink">{file.rejects.toLocaleString()}</dd></div>
                {(file.droppedRows ?? 0) > 0 && <div className="flex gap-2"><dt className="text-ink2">Filtered out</dt><dd className="font-semibold text-ink">{file.droppedRows!.toLocaleString()}</dd></div>}
              </dl>
              {file.droppedColumns.length > 0 && <p className="break-words border-t border-hairline pt-2 text-xs text-ink2">Dropped columns: <span className="font-mono [overflow-wrap:anywhere]">{file.droppedColumns.join(', ')}</span></p>}
            </div>
          )}
          maxHeight="40vh"
        />
      )}
      {result.skippedEntries.length > 0 && (
        <div className="rounded-md bg-gray20 px-3 py-2 text-xs text-ink2">
          <span className="font-medium text-ink">Skipped zip entries:</span>{' '}
          {result.skippedEntries.join(', ')}
        </div>
      )}
    </div>
  )
}

function errorText(err: ApiError): string {
  return `${err.status ? `HTTP ${err.status}: ` : ''}${err.message}`
}

export default function IngestPanel({ devAuth, ingestAllowed }: { devAuth: boolean; ingestAllowed?: boolean }) {
  const [zipFile, setZipFile] = useState<File | null>(null)
  const [force, setForce] = useState(false)
  const [zipProgress, setZipProgress] = useState(0)

  const [statsFile, setStatsFile] = useState<File | null>(null)
  const [usersFile, setUsersFile] = useState<File | null>(null)
  const [adoptionProgress, setAdoptionProgress] = useState(0)

  const upload = useUploadZip()
  const fetchNow = useFetchNow()
  const adoption = useUploadAdoption()

  const anyRunning = upload.isPending || fetchNow.isPending || adoption.isPending
  const blocked = ingestAllowed === false

  const onUploadZip = () => {
    if (!zipFile) return
    setZipProgress(0)
    upload.mutate({ file: zipFile, force, onProgress: setZipProgress })
  }

  const onUploadAdoption = () => {
    if (!statsFile && !usersFile) return
    setAdoptionProgress(0)
    adoption.mutate({ stats: statsFile, users: usersFile, onProgress: setAdoptionProgress })
  }

  return (
    <div className="space-y-4">
      {(blocked || (devAuth && ingestAllowed === undefined)) && (
        <Banner kind={blocked ? 'warn' : 'info'}>
          <div id="ingest-capability-note">
            {blocked ? 'Imports are disabled for this session by the server. Existing data remains available.' : 'Development sign-in is active. The server may require an explicit setting before accepting imports.'}
            <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium">Deployment details</summary><p className="mt-1">In development mode, CAPWATCH and adoption imports require DEV_ALLOW_REAL_INGEST=true. Administrative access is also required.</p></details>
          </div>
        </Banner>
      )}

      <p className="text-sm leading-relaxed text-ink2">Choose an extract source below. Workspace adoption can be updated separately.</p>
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2">
        <Card titleAs="h3"
          title={
            <span className="flex items-center gap-2">
              <FileArchive className="h-4 w-4 text-ink2" aria-hidden /> CAPWATCH Zip Upload
            </span>
          }
        >
          <div className="space-y-3">
            <p className="text-sm text-ink2">
              Upload a CAPWATCH extract zip (up to 250 MB). The dataset swaps in atomically after
              compute succeeds; a failed run leaves the current data untouched.
            </p>
            <label className="block space-y-2 text-sm font-semibold text-ink">
              CAPWATCH extract zip
              <input
                type="file"
                accept=".zip,application/zip"
                data-testid="ingest-zip-input"
                onChange={e => setZipFile(e.target.files?.[0] ?? null)}
                className={FILE_INPUT}
              />
            </label>
            <label className="flex cursor-pointer select-none items-start gap-3 rounded-lg border border-hairline bg-gray20 p-3 text-sm text-ink">
              <input
                type="checkbox"
                checked={force}
                onChange={e => setForce(e.target.checked)}
                data-testid="ingest-force-toggle"
                className="rounded accent-symbol"
              />
              Allow an extract with the same or an earlier date
            </label>
            <Button
              variant="primary"
              size="lg"
              data-testid="ingest-zip-upload"
              onClick={onUploadZip}
              disabled={blocked || !zipFile || anyRunning}
              aria-describedby={blocked ? "ingest-capability-note" : undefined}
            >
              {upload.isPending ? <Spinner /> : <Upload className="h-4 w-4" aria-hidden />}
              {upload.isPending
                ? zipProgress < 100
                  ? `Uploading ${zipProgress}%`
                  : 'Processing on the server...'
                : 'Upload and ingest'}
            </Button>
            {upload.isPending && <ProgressBar value={zipProgress} label="Upload progress" />}
            {upload.error && <Banner kind="error">Upload failed. {errorText(upload.error)}</Banner>}
            {upload.data && <IngestResultSummary result={upload.data} />}
          </div>
        </Card>

        <div className="space-y-4">
          <Card titleAs="h3"
            title={
              <span className="flex items-center gap-2">
                <CloudDownload className="h-4 w-4 text-ink2" aria-hidden /> eServices Fetch
              </span>
            }
          >
            <div className="space-y-3">
              <p className="text-sm text-ink2">
                Ask the server to download a fresh CAPWATCH extract from eServices with its
                configured credentials, then ingest it. The scheduled daily fetch uses the same
                path.
              </p>
              <Button
                variant="primary"
                size="lg"
                data-testid="ingest-fetch-now"
                onClick={() => fetchNow.mutate({ force })}
                disabled={blocked || anyRunning}
                aria-describedby={blocked ? "ingest-capability-note" : undefined}
              >
                {fetchNow.isPending ? <Spinner /> : <CloudDownload className="h-4 w-4" aria-hidden />}
                {fetchNow.isPending ? 'Fetching and ingesting...' : 'Fetch now'}
              </Button>
              {fetchNow.error && (
                <Banner kind="error">Fetch failed. {errorText(fetchNow.error)}</Banner>
              )}
              {fetchNow.data && <IngestResultSummary result={fetchNow.data} />}
            </div>
          </Card>

          <Card titleAs="h3"
            title={
              <span className="flex items-center gap-2">
                <FileSpreadsheet className="h-4 w-4 text-ink2" aria-hidden /> Google Adoption CSVs
              </span>
            }
          >
            <div className="space-y-3">
              <p className="text-sm text-ink2">
                Update Workspace adoption figures separately from CAPWATCH. Upload the statistics CSV, the users CSV, or both.
              </p>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Stats CSV (GoogleAdoptionStats.csv)
                <input
                  type="file"
                  accept=".csv,text/csv"
                  data-testid="ingest-adoption-stats-input"
                  onChange={e => setStatsFile(e.target.files?.[0] ?? null)}
                  className={`mt-1 font-sans font-normal normal-case tracking-normal ${FILE_INPUT}`}
                />
              </label>
              <label className="block space-y-2 text-sm font-semibold text-ink">
                Users CSV (GoogleAdoptionUsers.csv)
                <input
                  type="file"
                  accept=".csv,text/csv"
                  data-testid="ingest-adoption-users-input"
                  onChange={e => setUsersFile(e.target.files?.[0] ?? null)}
                  className={`mt-1 font-sans font-normal normal-case tracking-normal ${FILE_INPUT}`}
                />
              </label>
              <Button
                variant="primary"
                size="lg"
                data-testid="ingest-adoption-upload"
                onClick={onUploadAdoption}
                disabled={blocked || (!statsFile && !usersFile) || anyRunning}
                aria-describedby={blocked ? "ingest-capability-note" : undefined}
              >
                {adoption.isPending ? <Spinner /> : <Upload className="h-4 w-4" aria-hidden />}
                {adoption.isPending ? `Uploading ${adoptionProgress}%` : 'Upload adoption data'}
              </Button>
              {adoption.isPending && <ProgressBar value={adoptionProgress} label="Upload progress" />}
              {adoption.error && (
                <Banner kind="error">Adoption upload failed. {errorText(adoption.error)}</Banner>
              )}
              {adoption.data && <IngestResultSummary result={adoption.data} />}
            </div>
          </Card>
        </div>
      </div>
    </div>
  )
}
