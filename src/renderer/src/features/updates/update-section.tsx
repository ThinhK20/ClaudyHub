import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { UpdateAction } from './update-action'
import { updateText } from './update-text'
import { runUpdateAction, useUpdateState } from './use-update'

const CAN_CHECK = new Set(['idle', 'current', 'available', 'check-failed', 'download-failed'])

/** Settings content: what is known about updates, with a manual check. */
export function UpdateControls(): React.JSX.Element | null {
  const state = useUpdateState()
  if (!state) return null
  return (
    <>
      <p role="status" className="text-[13px]">
        {updateText(state)}
      </p>
      {state.status === 'unsupported' ? null : (
        <div className="flex gap-2">
          <UpdateAction state={state} />
          <Button size="sm" disabled={!CAN_CHECK.has(state.status)} onClick={() => runUpdateAction('updates:check')}>
            <RefreshCw /> Check for updates
          </Button>
        </div>
      )}
    </>
  )
}
