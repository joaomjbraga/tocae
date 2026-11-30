import assert from 'node:assert/strict'
import test from 'node:test'
import { readMutedPreference, saveMutedPreference } from './mutePreference.ts'

test('persists whether the player is muted', () => {
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const values = new Map()
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key) => values.get(key) ?? null,
        setItem: (key, value) => values.set(key, value),
      },
    },
  })

  try {
    assert.equal(readMutedPreference(), false)
    saveMutedPreference(true)
    assert.equal(readMutedPreference(), true)
    saveMutedPreference(false)
    assert.equal(readMutedPreference(), false)
  } finally {
    if (originalWindow) {
      Object.defineProperty(globalThis, 'window', originalWindow)
    } else {
      delete globalThis.window
    }
  }
})
