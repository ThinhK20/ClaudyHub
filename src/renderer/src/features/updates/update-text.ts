import type { UpdateState } from '@shared/domain'

export function updateText(state: UpdateState): string {
  switch (state.status) {
    case 'unsupported':
      return 'In-app updates work in the installed Windows app. Update this copy the way you got it.'
    case 'idle':
      return 'Not checked yet.'
    case 'checking':
      return 'Checking for updates…'
    case 'current':
      return 'You have the latest version.'
    case 'available':
      return `QA Hub ${state.version} is available.`
    case 'downloading':
      return `Downloading QA Hub ${state.version}: ${state.percent}%`
    case 'ready':
      return `QA Hub ${state.version} is ready. It installs when you restart or close the app.`
    case 'check-failed':
    case 'download-failed':
      return state.message
  }
}
