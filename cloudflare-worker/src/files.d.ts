declare module '*\.pem' {
  const content: string
  export default content
}

declare module '*\.png' {
  const content: ArrayBuffer
  export default content
}

// Only what we use; the full Node types would clash with the Workers ones.
declare module 'node:crypto' {
  export function createPrivateKey(options: { key: string; format: 'pem'; passphrase?: string }): {
    export(options: { type: 'pkcs1'; format: 'pem' }): string
  }
}
