import { BrowserWindow, app, dialog, ipcMain, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { IPC_CHANNELS } from '@shared/ipc'
import { translate } from '@shared/i18n'
import { sendCommand } from './commands'
import { getAppLocale } from './locale'
import { getMainWindow } from './windows'

const { autoUpdater } = electronUpdater

const REPOSITORY = 'joaomjbraga/tocae'
const RELEASES_PAGE_URL = `https://github.com/${REPOSITORY}/releases/latest`
const LATEST_RELEASE_API_URL = `https://api.github.com/repos/${REPOSITORY}/releases/latest`
const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
const REQUEST_TIMEOUT_MS = 10_000

function isStableVersion(version: string): boolean {
  return /^v?\d+\.\d+\.\d+$/.test(version)
}

function isNewerVersion(candidate: string, current: string): boolean {
  if (!isStableVersion(candidate) || !isStableVersion(current)) return false

  const candidateParts = candidate.replace(/^v/, '').split('.').map(Number)
  const currentParts = current.replace(/^v/, '').split('.').map(Number)
  for (let index = 0; index < candidateParts.length; index += 1) {
    if (candidateParts[index] > currentParts[index]) return true
    if (candidateParts[index] < currentParts[index]) return false
  }
  return false
}

async function fetchLatestVersion(): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(LATEST_RELEASE_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'Tocae',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    })

    if (response.status === 404) return null
    if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}`)

    const payload: unknown = await response.json()
    if (
      typeof payload !== 'object' ||
      payload === null ||
      !('tag_name' in payload) ||
      typeof payload.tag_name !== 'string'
    ) {
      throw new Error('The latest GitHub release has no valid tag name')
    }

    const version = payload.tag_name.replace(/^v/, '')
    if (!isStableVersion(version)) throw new Error(`Unsupported release version: ${version}`)
    return version
  } finally {
    clearTimeout(timeout)
  }
}

async function checkForUpdates(): Promise<void> {
  if (!app.isPackaged) return

  try {
    const version = await fetchLatestVersion()
    if (version && isNewerVersion(version, app.getVersion())) {
      sendCommand({ type: 'update-available', version })
    }
  } catch (error) {
    console.warn('Could not check for Tocaê updates', error)
  }
}

async function promptToInstallUpdate(version: string): Promise<void> {
  const locale = getAppLocale()
  const options = {
    type: 'info' as const,
    title: translate(locale, 'updates.downloadedTitle'),
    message: translate(locale, 'updates.downloadedMessage', { version }),
    buttons: [
      translate(locale, 'updates.restartNow'),
      translate(locale, 'updates.later'),
    ],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
  }
  const window = getMainWindow()

  try {
    const result = window
      ? await dialog.showMessageBox(window, options)
      : await dialog.showMessageBox(options)
    if (result.response === 0) autoUpdater.quitAndInstall()
  } catch (error) {
    console.warn('Could not prompt to install the Tocaê update', error)
  }
}

function startWindowsUpdateChecks(): void {
  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.on('update-downloaded', ({ version }) => {
    void promptToInstallUpdate(version)
  })
  autoUpdater.on('error', (error) => {
    console.warn('Could not download Tocaê update', error)
    void checkForUpdates()
  })

  const check = () => {
    void autoUpdater.checkForUpdates().catch((error: unknown) => {
      console.warn('Could not check for Tocaê updates', error)
    })
  }
  check()
  const timer = setInterval(check, UPDATE_CHECK_INTERVAL_MS)
  app.once('will-quit', () => clearInterval(timer))
}

export function startUpdateChecks(): void {
  if (!app.isPackaged) return

  if (process.platform === 'win32') {
    startWindowsUpdateChecks()
    return
  }

  void checkForUpdates()
  const timer = setInterval(() => void checkForUpdates(), UPDATE_CHECK_INTERVAL_MS)
  app.once('will-quit', () => clearInterval(timer))
}

export function registerUpdateIpc(): void {
  ipcMain.handle(IPC_CHANNELS.RELEASES_OPEN, (event) => {
    const window = getMainWindow()
    if (!window || BrowserWindow.fromWebContents(event.sender) !== window) {
      throw new Error('Release page requested by an unknown window')
    }
    return shell.openExternal(RELEASES_PAGE_URL)
  })
}
