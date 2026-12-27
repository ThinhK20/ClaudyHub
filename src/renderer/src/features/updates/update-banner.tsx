import { useState } from 'react'
import { X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { UpdateAction } from './update-action'
import { updateText } from './update-text'
import { useUpdateState } from './use-update'

/** Bar above the app while an update is available, downloading or ready. Hiding it lasts until the next step or launch. */
export function UpdateBanner(): React.JSX.Element | null {
  const state = useUpdateState()
  const [hidden, setHidden] = useState<string | null>(null)
  if (!state || !('version' in state)) return null
  const step = `${state.status} ${state.version}`
  if (hidden === step) return null
  return (
    <div role="status" aria-label="App update" className="flex shrink-0 items-center gap-3 border-b border-line bg-accent-soft px-4 py-1.5 text-[12.5px]">
      <span className="min-w-0 flex-1 truncate">{updateText(state)}</span>
      <UpdateAction state={state} />
      <Button size="icon" variant="ghost" aria-label="Hide update notice" title="Hide" onClick={() => setHidden(step)}>
        <X />
      </Button>
    </div>
  )
}
