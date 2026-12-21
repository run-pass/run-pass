import { createPrivateKey } from 'node:crypto'

type SignerKeyEnv = { SIGNER_KEY: string; SIGNER_KEY_PASSPHRASE: string }
type SignerKey = { signerKey: string; signerKeyPassphrase?: string }

let cached: { env: SignerKeyEnv; key: SignerKey } | undefined

/**
 * passkit-generator can decrypt the key in plain JavaScript for every pass,
 * but that is a third of the work of making one. Decrypt it once, natively.
 */
export function getSignerKey({ SIGNER_KEY, SIGNER_KEY_PASSPHRASE }: SignerKeyEnv): SignerKey {
  if (cached?.env.SIGNER_KEY !== SIGNER_KEY || cached.env.SIGNER_KEY_PASSPHRASE !== SIGNER_KEY_PASSPHRASE) {
    cached = {
      env: { SIGNER_KEY, SIGNER_KEY_PASSPHRASE },
      key: decrypt(SIGNER_KEY, SIGNER_KEY_PASSPHRASE),
    }
  }

  return cached.key
}

function decrypt(key: string, passphrase: string): SignerKey {
  try {
    return {
      signerKey: createPrivateKey({ key, format: 'pem', passphrase })
        .export({ type: 'pkcs1', format: 'pem' }),
    }
  } catch {
    // Slower, but it can read some formats that the runtime can't.
    return { signerKey: key, signerKeyPassphrase: passphrase }
  }
}
