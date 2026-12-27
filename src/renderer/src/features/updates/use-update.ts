import { useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { UpdateState } from '@shared/domain'
import { call, useAppEvent } from '@/lib/ipc'
import { keys } from '@/lib/queries'
import { errorText } from '@/lib/utils'

/** Current update state, kept live by main-process events. */
export function useUpdateState(): UpdateState | undefined {
  const client = useQueryClient()
  useAppEvent('updates:changed', (state) => client.setQueryData(keys.updates, state))
  return useQuery({ queryKey: keys.updates, queryFn: () => call('updates:get') }).data
}

export function runUpdateAction(channel: 'updates:check' | 'updates:download' | 'updates:install'): void {
  call(channel).catch((error: unknown) => toast.error(errorText(error)))
}
