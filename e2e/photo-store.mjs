// Stands in for Vercel Blob, which has no local version, so a browser test can save photos without uploading anything
// (decision 0015). Playwright starts it before the store, which sends it every photo it saves.
//
//   PUT /?pathname=<name>  keep a photo in memory and answer with its address, as Vercel Blob does
//   GET /photos/<name>     give the photo back
//   GET /?mode=ok|down     take photos (the default), or refuse them all
//
// The addresses it hands out are on the store's own site, which the store trusts. servePhotos in admin.ts brings the
// browser's requests for them here.
import http from 'node:http'

export const PHOTO_PORT = 5436

const photos = new Map()
let down = false

const server = http.createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url ?? '/', 'http://localhost')
  if (req.method === 'PUT') {
    const file = Buffer.concat(await Array.fromAsync(req))
    // An answer the store takes as final. It would keep retrying after a server error.
    if (down) return res.writeHead(403).end(JSON.stringify({ error: { code: 'forbidden' } }))
    const address = `/photos/${searchParams.get('pathname')}`
    photos.set(address, file)
    return res.end(JSON.stringify({ url: address, downloadUrl: address, pathname: searchParams.get('pathname'), contentType: 'image/webp' }))
  }
  if (pathname === '/') {
    down = searchParams.get('mode') === 'down'
    return res.end('ok')
  }
  const photo = photos.get(pathname)
  return photo ? res.writeHead(200, { 'content-type': 'image/webp' }).end(photo) : res.writeHead(404).end()
})

if (process.argv[1] === import.meta.filename) server.listen(PHOTO_PORT)
