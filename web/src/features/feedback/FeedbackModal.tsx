import { useState } from 'react'
import { CheckCircle2 } from 'lucide-react'
import type { FeedbackCategory, FeedbackResponse } from '@shared/contracts'
import { ApiError, submitFeedback } from '../../api/client'
import { Banner, Button, Modal, Spinner } from '../../components/ui'

/** Server caps (server/src/api/feedback.ts feedbackSchema; contracts.ts). */
export const FEEDBACK_TITLE_MAX = 200
export const FEEDBACK_BODY_MAX = 5000

const CATEGORIES: readonly { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: 'Bug report' },
  { value: 'feature', label: 'Feature request' },
  { value: 'question', label: 'Question' },
  { value: 'other', label: 'Other' },
]

/** The GitHub mirror is fire-and-forget server-side; show the number only if a response carries one. */
function githubIssueOf(res: FeedbackResponse): number | null {
  const issue = (res as { githubIssue?: unknown }).githubIssue
  return typeof issue === 'number' ? issue : null
}

function submitErrorMessage(err: unknown): string {
  if (err instanceof ApiError && err.status === 429) {
    return 'Feedback is rate limited (5 messages per hour per person). Please wait a while and try again.'
  }
  if (err instanceof Error && err.message) return err.message
  return 'Could not send feedback. Please try again.'
}

function counterClass(length: number, max: number): string {
  return length >= max ? 'text-scarlet' : 'text-ink2'
}

export default function FeedbackModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [category, setCategory] = useState<FeedbackCategory>('bug')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<FeedbackResponse | null>(null)

  const close = () => {
    // Keep an unsent draft across accidental closes; clear everything once sent.
    if (result) {
      setCategory('bug')
      setTitle('')
      setBody('')
      setResult(null)
    }
    setError(null)
    onClose()
  }

  const onSubmit = async () => {
    setSubmitting(true)
    setError(null)
    try {
      const res = await submitFeedback({ category, title: title.trim(), body: body.trim() })
      setResult(res)
    } catch (err) {
      setError(submitErrorMessage(err))
    } finally {
      setSubmitting(false)
    }
  }

  const canSubmit = !submitting && title.trim().length > 0 && body.trim().length > 0

  return (
    <Modal
      open={open}
      onClose={close}
      title="Send feedback"
      description="Share a problem, an idea, or a question."
      footer={
        result === null ? (
          <div className="flex items-center justify-end gap-2">
            <Button variant="secondary" onClick={close} data-testid="feedback-cancel">
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => void onSubmit()}
              disabled={!canSubmit}
              data-testid="feedback-submit"
            >
              {submitting && <Spinner className="text-paper" />}
              {submitting ? 'Sending...' : 'Send feedback'}
            </Button>
          </div>
        ) : (
          <div className="flex items-center justify-end">
            <Button variant="primary" onClick={close} data-testid="feedback-done">
              Done
            </Button>
          </div>
        )
      }
    >
      {result !== null ? (
        <div data-testid="feedback-success" className="flex flex-col items-center gap-2 py-4 text-center">
          <CheckCircle2 className="h-10 w-10 text-symbol" aria-hidden />
          <div className="text-sm font-semibold text-ink">Feedback sent. Thank you!</div>
          <div className="text-sm text-ink2">
            Recorded as feedback #{result.id}
            {githubIssueOf(result) !== null && <> and filed as GitHub issue #{githubIssueOf(result)}</>}.
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {error && (
            <Banner kind="error" className="text-sm">
              <span data-testid="feedback-error">{error}</span>
            </Banner>
          )}
          <div>
            <label htmlFor="feedback-category" className="mb-1 block text-sm font-semibold text-ink">
              Category
            </label>
            <select
              id="feedback-category"
              data-testid="feedback-category"
              value={category}
              onChange={e => setCategory(e.target.value as FeedbackCategory)}
              className="w-full rounded-md border border-hairline bg-paper px-3 py-2.5 text-sm text-ink focus:border-symbol focus:outline-none"
            >
              {CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="feedback-title" className="text-sm font-semibold text-ink">
                Title
              </label>
              <span className={`text-xs ${counterClass(title.length, FEEDBACK_TITLE_MAX)}`}>
                {title.length}/{FEEDBACK_TITLE_MAX}
              </span>
            </div>
            <input
              id="feedback-title"
              data-testid="feedback-title"
              type="text"
              aria-required="true"
              value={title}
              maxLength={FEEDBACK_TITLE_MAX}
              onChange={e => setTitle(e.target.value)}
              placeholder="One-line summary"
              className="w-full rounded-md border border-hairline px-3 py-2.5 text-sm text-ink focus:border-symbol focus:outline-none"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="feedback-body" className="text-sm font-semibold text-ink">
                Details
              </label>
              <span className={`text-xs ${counterClass(body.length, FEEDBACK_BODY_MAX)}`}>
                {body.length}/{FEEDBACK_BODY_MAX}
              </span>
            </div>
            <textarea
              id="feedback-body"
              data-testid="feedback-body"
              value={body}
              aria-required="true"
              maxLength={FEEDBACK_BODY_MAX}
              onChange={e => setBody(e.target.value)}
              rows={7}
              aria-describedby="feedback-detail-help"
              placeholder="What happened, what you expected, or what you would like to see"
              className="w-full rounded-md border border-hairline px-3 py-2.5 text-sm text-ink focus:border-symbol focus:outline-none"
            />
          </div>
          <p id="feedback-detail-help" className="text-sm leading-relaxed text-ink2">
            {category === 'bug' ? 'Helpful details: which page, what you did, what happened, and what you expected.' : category === 'feature' ? 'Describe the task you want to accomplish and how this change would help.' : 'Tell us what you need to understand or what you would like to share.'}
          </p>
          <p className="border-t border-hairline pt-3 text-xs text-ink2">
            Your name and email are recorded with the feedback so we can follow up.
          </p>
        </div>
      )}
    </Modal>
  )
}
