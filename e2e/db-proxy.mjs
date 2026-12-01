// Sits between the store under test and Postgres, so a browser test can make the database slow, unreachable or silent
// with no test code in the store. Playwright starts it before the store.
//
// The store connects to PROXY_PORT. A test changes how the proxy behaves with GET http://localhost:CONTROL_PORT/?…
//   mode=ok    pass everything through (the default), after `delay` ms when it's set
//   mode=down  refuse new connections and cut the open ones, like a database that has gone away
//   mode=drop  wait `delay` ms after Postgres answers, then cut the connection instead of passing the answer on
//   mode=hold  never pass on Postgres's answers, like a database that has stopped responding
import http from 'node:http'
import net from 'node:net'

export const PROXY_PORT = 5434
export const CONTROL_PORT = 5435
const POSTGRES = { host: 'localhost', port: 5433 }

let settings = { mode: 'ok', delay: 0 }
const open = new Set()

function answer(client, chunk) {
  if (settings.mode === 'hold') return
  const send = () => (settings.mode === 'drop' ? client.destroy() : client.write(chunk))
  // The same wait for every chunk keeps them in order.
  if (settings.delay > 0) setTimeout(send, settings.delay)
  else send()
}

const proxy = net.createServer((client) => {
  const server = net.connect(POSTGRES)
  open.add(client)
  client.on('data', (chunk) => server.write(chunk))
  server.on('data', (chunk) => answer(client, chunk))
  const close = () => {
    open.delete(client)
    client.destroy()
    server.destroy()
  }
  client.on('close', close).on('error', close)
  server.on('close', close).on('error', close)
})

const control = http.createServer((req, res) => {
  const query = new URL(req.url ?? '/', 'http://localhost').searchParams
  const wasOk = settings.mode === 'ok'
  settings = { mode: query.get('mode') ?? 'ok', delay: Number(query.get('delay') ?? 0) }
  // A connection that lost an answer while held or dropped can never be used again, so the store has to open new ones.
  if (settings.mode === 'down' || !wasOk) for (const client of open) client.destroy()
  // Stop listening, so a new connection is refused at once. One accepted and then closed can look to the store like a
  // passing blip, and it keeps retrying for up to 30 s instead of failing (bug 12).
  if (settings.mode === 'down') proxy.close()
  // Answer only once listening again, or the test's next page load could be refused.
  else if (!proxy.listening) return proxy.listen(PROXY_PORT, () => res.end(JSON.stringify(settings)))
  res.end(JSON.stringify(settings))
})

if (process.argv[1] === import.meta.filename) {
  proxy.listen(PROXY_PORT)
  control.listen(CONTROL_PORT)
}
