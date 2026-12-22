import { importPKCS8, SignJWT } from 'jose'
import type { Env } from './bindings'
import type { PassRequest } from './passRequest'
import type { ResolvedPassLocation } from './routeCoordinates'
import { toGoogleMerchantLocation } from './routeCoordinates'

export const GOOGLE_WALLET_SAVE_URL_PREFIX = 'https://pay.google.com/gp/v/save/'

// Google warns that saves may fail when the encoded JWT is longer than this.
// https://developers.google.com/wallet/generic/use-cases/jwt
export const MAX_JWT_LENGTH = 1800

const JWT_HEADER = { alg: 'RS256', typ: 'JWT' }
const JWT_LIFETIME_SECONDS = 60 * 60
const RS256_SIGNATURE_BYTES = 256

export type GoogleWalletConfig = {
  serviceAccountEmail: string
  privateKey: string
  classId: string
}

export function getGoogleWalletConfig(env: Env): GoogleWalletConfig {
  const {
    GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL: serviceAccountEmail,
    GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY: privateKey,
    GOOGLE_WALLET_CLASS_ID: classId,
  } = env

  if (!serviceAccountEmail || !privateKey || !classId) {
    throw new Error('Google Wallet is not configured: check the GOOGLE_WALLET_* bindings')
  }

  return { serviceAccountEmail, privateKey, classId }
}

function localized(value: string) {
  return { defaultValue: { language: 'en', value } }
}

// Every byte here counts towards MAX_JWT_LENGTH, so nothing is repeated: the
// name is the header and the parkrun ID is the text under the barcode.
export function buildGoogleWalletObject(
  { barcode, name }: PassRequest,
  classId: string,
  locations: ResolvedPassLocation[],
) {
  const [issuerId] = classId.split('.')

  return {
    id: `${issuerId}.${crypto.randomUUID().replaceAll('-', '')}`,
    classId,
    state: 'ACTIVE',
    cardTitle: localized('getrunpass.com parkrun pass'),
    header: localized(name ?? 'parkrun barcode'),
    hexBackgroundColor: '#495d4e',
    barcode: { type: 'CODE_128', value: barcode, alternateText: barcode },
    ...(locations.length > 0 && {
      merchantLocations: locations.map(toGoogleMerchantLocation),
    }),
  }
}

export function buildGoogleWalletClaims(
  passRequest: PassRequest,
  config: GoogleWalletConfig,
  locations: ResolvedPassLocation[],
  issuedAt: number,
) {
  return {
    iss: config.serviceAccountEmail,
    aud: 'google',
    typ: 'savetowallet',
    iat: issuedAt,
    exp: issuedAt + JWT_LIFETIME_SECONDS,
    // Only Google's JavaScript button checks origins; we use a plain link.
    origins: [],
    payload: {
      genericObjects: [
        buildGoogleWalletObject(passRequest, config.classId, locations),
      ],
    },
  }
}

function encodedJwtLength(claims: object): number {
  const base64Length = (bytes: number) => Math.ceil((bytes * 4) / 3)
  const jsonBytes = (value: object) =>
    new TextEncoder().encode(JSON.stringify(value)).length

  return (
    base64Length(jsonBytes(JWT_HEADER)) +
    base64Length(jsonBytes(claims)) +
    base64Length(RS256_SIGNATURE_BYTES) +
    2 // the dots between the three parts
  )
}

export async function buildGoogleWalletSaveLink(
  passRequest: PassRequest,
  config: GoogleWalletConfig,
  locations: ResolvedPassLocation[],
): Promise<string> {
  const issuedAt = Math.floor(Date.now() / 1000)
  let included = locations
  let claims = buildGoogleWalletClaims(passRequest, config, included, issuedAt)

  // A long name can still push us over. A pass with fewer reminders beats a
  // link that will not save.
  while (encodedJwtLength(claims) > MAX_JWT_LENGTH && included.length > 0) {
    included = included.slice(0, -1)
    claims = buildGoogleWalletClaims(passRequest, config, included, issuedAt)
  }

  // Keys copied out of the service account JSON may carry escaped newlines.
  const key = await importPKCS8(config.privateKey.replace(/\\n/g, '\n'), JWT_HEADER.alg)
  const jwt = await new SignJWT(claims).setProtectedHeader(JWT_HEADER).sign(key)

  return `${GOOGLE_WALLET_SAVE_URL_PREFIX}${jwt}`
}
