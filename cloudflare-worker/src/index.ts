import { Buffer } from 'buffer'
import { Hono } from 'hono'
import { PKPass } from 'passkit-generator'
import icon from './assets/icon.png'
import { pass } from './assets/pass'
import wwdr from './assets/wwdr.pem'
import type { Env } from './bindings'
import { buildGoogleWalletSaveLink, getGoogleWalletConfig } from './googleWallet'
import { EVENTS_CACHE_TTL_SECONDS, getEventsJson, toPickerEvents } from './locationMapping'
import { BadRequestError, parsePassRequest } from './passRequest'
import {
  resolvePassLocationsForPass,
  toApplePassLocation,
} from './routeCoordinates'
import { getSignerKey } from './signerKey'

type AppBindings = {
  Bindings: Env
}

async function resolveLocations(locationIds: string[]) {
  // Most passes have no locations; don't make them depend on parkrun being up.
  if (locationIds.length === 0) {
    return []
  }

  const { data: eventsJson } = await getEventsJson()
  return resolvePassLocationsForPass(locationIds, eventsJson)
}

const app = new Hono<AppBindings>()

app.get('/github', c => c.redirect('https://github.com/run-pass/run-pass/', 307))

app.get('/passbook', async c => {
  const { barcode, name, locations } = parsePassRequest(new URL(c.req.url))
  const resolvedLocations = await resolveLocations(locations)

  if (c.env.RUNPASS_TEST_PKPASS) {
    return new Response(c.env.RUNPASS_TEST_PKPASS, {
      headers: { 'Content-Type': 'application/vnd.apple.pkpass' },
    })
  }

  const passObj = new PKPass(
    {
      'pass.json': Buffer.from(
        JSON.stringify(pass(barcode, c.env, locations, name)),
        'utf-8',
      ),
      'icon.png': Buffer.from(icon),
    },
    {
      wwdr,
      signerCert: c.env.SIGNER_CERT,
      ...getSignerKey(c.env),
    },
    {
      serialNumber: crypto.randomUUID(),
    },
  )

  passObj.setLocations(
    ...resolvedLocations.map(toApplePassLocation),
  )
  passObj.setBarcodes(
    {
      format: 'PKBarcodeFormatCode128',
      message: barcode,
      messageEncoding: 'iso-8859-1',
      altText: barcode,
    },
    {
      format: 'PKBarcodeFormatQR',
      message: barcode,
      messageEncoding: 'iso-8859-1',
      altText: barcode,
    },
  )

  return new Response(passObj.getAsBuffer(), {
    headers: { 'Content-Type': 'application/vnd.apple.pkpass' },
  })
})

app.get('/google-wallet', async c => {
  const passRequest = parsePassRequest(new URL(c.req.url))
  const config = getGoogleWalletConfig(c.env)
  const locations = await resolveLocations(passRequest.locations)

  return c.redirect(await buildGoogleWalletSaveLink(passRequest, config, locations), 302)
})

app.get('/events.json', async c => {
  const { data, etag } = await getEventsJson()
  const reqEtag = c.req.header('if-none-match')
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': `public, max-age=${EVENTS_CACHE_TTL_SECONDS}`,
    ...(etag ? { ETag: etag } : {}),
  }

  if (etag && reqEtag === etag) {
    return new Response(null, { status: 304, headers })
  }

  return Response.json(toPickerEvents(data), { headers })
})

app.onError((err, c) => {
  if (err instanceof BadRequestError) {
    return c.text(err.message, 400)
  }

  console.error(err)
  return c.text('Something went wrong. Please try again later.', 500)
})

app.notFound(() => new Response('Not Found.', { status: 404 }))

export default app
