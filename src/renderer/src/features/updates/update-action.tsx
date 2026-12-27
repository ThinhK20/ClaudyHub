import { useState } from 'react'
import { Download, RotateCw } from 'lucide-react'
import type { UpdateState } from '@shared/domain'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { runUpdateAction } from './use-update'

function RestartButton({ version }: { version: string }): React.JSX.Element {
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <Button size="sm" variant="primary" onClick={() => setConfirming(true)}>
        <RotateCw /> Restart to update
      </Button>
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Restart and install ${version}?`}
        description="QA Hub closes, installs the update and opens again."
        footer={
          <>
            <Button size="sm" onClick={() => setConfirming(false)}>
              Not yet
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                setConfirming(false)
                runUpdateAction('updates:install')
              }}
            >
              Restart now
            </Button>
          </>
        }
      >
        <p className="text-[13px] text-muted">Save any document you are editing first. Unsaved changes are lost, and AI answers in progress stop.</p>
      </Dialog>
    </>
  )
}

/** The next step for an update that has been found: download it, retry, or restart. */
export function UpdateAction({ state }: { state: UpdateState }): React.JSX.Element | null {
  if (state.status === 'ready') return <RestartButton version={state.version} />
  if (state.status !== 'available' && state.status !== 'download-failed') return null
  return (
    <Button size="sm" variant="primary" onClick={() => runUpdateAction('updates:download')}>
      <Download /> {state.status === 'available' ? 'Download update' : 'Try again'}
    </Button>
  )
}
