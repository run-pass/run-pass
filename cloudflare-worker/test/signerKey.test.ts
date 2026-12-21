import { describe, expect, it } from 'vitest'
import { getSignerKey } from '../src/signerKey'

describe('signer key', () => {
  it('hands over a key the runtime cannot read, rather than failing', () => {
    const env = { SIGNER_KEY: 'unreadable', SIGNER_KEY_PASSPHRASE: 'secret' }

    expect(getSignerKey(env)).toEqual({ signerKey: 'unreadable', signerKeyPassphrase: 'secret' })
  })

  it('does not reuse a key after it is rotated', () => {
    getSignerKey({ SIGNER_KEY: 'old', SIGNER_KEY_PASSPHRASE: 'secret' })

    expect(getSignerKey({ SIGNER_KEY: 'new', SIGNER_KEY_PASSPHRASE: 'secret' }).signerKey).toBe('new')
  })
})
