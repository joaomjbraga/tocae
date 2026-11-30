const STORAGE_KEY = 'tocae.player-muted.v1'

export function readMutedPreference(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'true'
  } catch (error) {
    console.warn('Could not read the muted preference', error)
    return false
  }
}

export function saveMutedPreference(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(muted))
  } catch (error) {
    console.error('Could not save the muted preference', error)
  }
}
