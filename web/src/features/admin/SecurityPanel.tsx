import { useState } from 'react'
import { LogOut, ShieldAlert } from 'lucide-react'
import { Banner, Button, Card, Modal, Spinner } from '../../components/ui'
import { useRevokeAllSessions } from './adminApi'

export default function SecurityPanel() {
  const [confirming, setConfirming] = useState(false)
  const revoke = useRevokeAllSessions()

  const onConfirm = () => {
    revoke.mutate(undefined, {
      onSuccess: () => {
        // The server deletes every session including this one and clears the
        // cookie, so the only sensible next stop is the login page.
        window.location.href = '/login'
      },
    })
  }

  return (
    <Card titleAs="h3" className="border-scarlet/30"
      title={
        <span className="flex items-center gap-2">
          <ShieldAlert className="h-4 w-4 text-ink2" aria-hidden /> Session control
        </span>
      }
    >
      <div className="space-y-5">
        <div className="space-y-1">
          <p className="font-display text-lg font-semibold text-ink">Sign out everyone</p>
          <p className="mt-1 text-sm leading-relaxed text-ink2">This applies to every active session, including yours. Members will need to sign in again.</p>
        </div>
        <p className="text-sm text-ink2">
          Use this after a suspected session leak or when removing someone's access immediately.
        </p>
        <Button
          variant="danger"
          data-testid="sessions-revoke-all"
          onClick={() => setConfirming(true)}
          disabled={revoke.isPending}
        >
          <LogOut className="h-4 w-4" aria-hidden /> Revoke all sessions
        </Button>
        {revoke.error && (
          <Banner kind="error">
            Revoke failed ({revoke.error.status || 'network'}): {revoke.error.message}
          </Banner>
        )}
      </div>

      <Modal
        open={confirming}
        onClose={() => (revoke.isPending ? undefined : setConfirming(false))}
        title="Revoke all sessions?"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => setConfirming(false)}
              disabled={revoke.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              data-testid="sessions-revoke-all-confirm"
              onClick={onConfirm}
              disabled={revoke.isPending}
            >
              {revoke.isPending && <Spinner />}
              {revoke.isPending ? 'Revoking...' : 'Yes, revoke everything'}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink">
          Every signed-in user, including you, will be logged out immediately and redirected to the
          login page. This cannot be undone.
        </p>
      </Modal>
    </Card>
  )
}
