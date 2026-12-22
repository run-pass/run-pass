import { SELF, createExecutionContext, waitOnExecutionContext } from 'cloudflare:test'
import { decodeJwt, decodeProtectedHeader } from 'jose'
import { describe, expect, it } from 'vitest'
import {
  GOOGLE_WALLET_SAVE_URL_PREFIX,
  MAX_JWT_LENGTH,
  buildGoogleWalletObject,
  buildGoogleWalletSaveLink,
} from '../src/googleWallet'
import type { buildGoogleWalletClaims } from '../src/googleWallet'
import worker from '../src/index'
import type { ResolvedPassLocation } from '../src/routeCoordinates'
import { GOOGLE_WALLET_TEST_BINDINGS } from './googleWalletTestBindings'
import { installFetchMock, mockEventsResponse, mockRouteResponses } from './helpers'

installFetchMock()

// As long as the real values, so the length tests are realistic.
const config = {
  serviceAccountEmail: 'runpass-google-wallet@example12.iam.gserviceaccount.com',
  privateKey: GOOGLE_WALLET_TEST_BINDINGS.GOOGLE_WALLET_SERVICE_ACCOUNT_PRIVATE_KEY,
  classId: '3388000000000000000.runpass.parkrun',
}

function location(index = 0): ResolvedPassLocation {
  return {
    latitude: -37.8109921 - index,
    longitude: 144.9357912 - index,
    source: 'finish',
    relevantText: `Event ${index} parkrun`,
    eventname: `event${index}`,
  }
}

const tenLocations = Array.from({ length: 10 }, (_, index) => location(index))

function readSaveLink(link: string | null) {
  expect(link).toMatch(/^https:\/\/pay\.google\.com\/gp\/v\/save\/[\w-]+\.[\w-]+\.[\w-]+$/)
  const jwt = link!.slice(GOOGLE_WALLET_SAVE_URL_PREFIX.length)
  const claims = decodeJwt<ReturnType<typeof buildGoogleWalletClaims>>(jwt)
  return { jwt, claims, pass: claims.payload.genericObjects[0] }
}

function fetchManually(path: string) {
  return SELF.fetch(new Request(`https://getrunpass.test${path}`, { redirect: 'manual' }))
}

describe('Google Wallet pass', () => {
  it('shows the name, parkrun ID and locations', () => {
    const pass = buildGoogleWalletObject(
      { barcode: 'A1234567', name: 'Runner One', locations: ['event0'] },
      config.classId,
      [location()],
    )

    expect(pass.id).toMatch(/^3388000000000000000\.[\w-]+$/)
    expect(pass.classId).toBe(config.classId)
    expect(pass.barcode).toEqual({
      type: 'CODE_128',
      value: 'A1234567',
      alternateText: 'A1234567',
    })
    expect(pass.header.defaultValue.value).toBe('Runner One')
    expect(pass.merchantLocations).toEqual([{ latitude: -37.811, longitude: 144.9358 }])
  })

  it('leaves out the optional fields when they are not given', () => {
    const pass = buildGoogleWalletObject({ barcode: 'A1', locations: [] }, config.classId, [])

    expect(pass.header.defaultValue.value).toBe('parkrun barcode')
    expect(pass).not.toHaveProperty('merchantLocations')
  })

  it('keeps all ten locations within the length Google can save', async () => {
    const { jwt, pass } = readSaveLink(await buildGoogleWalletSaveLink(
      { barcode: 'A12345678', name: 'Alexandra Smith', locations: [] },
      config,
      tenLocations,
    ))

    expect(pass.merchantLocations).toHaveLength(10)
    expect(jwt.length).toBeLessThanOrEqual(MAX_JWT_LENGTH)
  })

  it('drops locations rather than exceed the length limit', async () => {
    const { jwt, pass } = readSaveLink(await buildGoogleWalletSaveLink(
      { barcode: 'A1234567890', name: '🏃'.repeat(50), locations: [] },
      config,
      tenLocations,
    ))

    expect(jwt.length).toBeLessThanOrEqual(MAX_JWT_LENGTH)
    expect(pass.merchantLocations!.length).toBeLessThan(10)
  })
})

describe('GET /google-wallet', () => {
  it('redirects to a signed save link without fetching parkrun data', async () => {
    const response = await fetchManually('/google-wallet?barcode=a1234567')

    expect(response.status).toBe(302)
    const { jwt, claims, pass } = readSaveLink(response.headers.get('location'))
    expect(decodeProtectedHeader(jwt)).toEqual({ alg: 'RS256', typ: 'JWT' })
    expect(claims).toMatchObject({
      iss: GOOGLE_WALLET_TEST_BINDINGS.GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL,
      aud: 'google',
      typ: 'savetowallet',
    })
    expect(claims.exp - claims.iat).toBe(3600)
    expect(pass.barcode.value).toBe('A1234567')
  })

  it('includes selected locations once each', async () => {
    mockEventsResponse()
    mockRouteResponses()

    const response = await fetchManually(
      '/google-wallet?barcode=A1234567&locations=bushy&locations=bushy',
    )

    expect(readSaveLink(response.headers.get('location')).pass.merchantLocations)
      .toEqual([{ latitude: 51.9, longitude: -0.9 }])
  })

  it('cuts long names without splitting an emoji', async () => {
    const response = await fetchManually(
      `/google-wallet?barcode=A1&name=${encodeURIComponent('🏃'.repeat(60))}`,
    )

    expect(readSaveLink(response.headers.get('location')).pass.header.defaultValue.value)
      .toBe('🏃'.repeat(50))
  })

  it('reports missing configuration as a server error without details', async () => {
    const ctx = createExecutionContext()
    const response = await worker.fetch(
      new Request('https://getrunpass.test/google-wallet?barcode=A1234567'),
      {
        SIGNER_CERT: '',
        SIGNER_KEY: '',
        SIGNER_KEY_PASSPHRASE: '',
        PASS_TYPE_IDENTIFIER: '',
        TEAM_IDENTIFIER: '',
      },
      ctx,
    )
    await waitOnExecutionContext(ctx)

    expect(response.status).toBe(500)
    expect(await response.text()).not.toContain('GOOGLE_WALLET')
  })
})

describe.each(['/passbook', '/google-wallet'])('%s input checks', path => {
  it.each([
    ['no barcode', ''],
    ['a blank barcode', '?barcode=%20'],
    ['text that is not a parkrun ID', '?barcode=call%20this%20number'],
    ['an ID without the A', '?barcode=1234567'],
  ])('rejects %s', async (_, query) => {
    const response = await fetchManually(`${path}${query}`)

    expect(response.status).toBe(400)
    expect(await response.text()).toMatch(/barcode/)
  })
})
