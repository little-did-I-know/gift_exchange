// Serves the built site from this computer so you can host a draw without GitHub Pages.
// Usage: npm run host            (builds first if needed)
//        npm run host -- --port 8080
import { existsSync } from 'node:fs'
import { networkInterfaces } from 'node:os'
import { build, preview } from 'vite'

const portFlag = process.argv.indexOf('--port')
const port = portFlag > -1 ? Number(process.argv[portFlag + 1]) : 4173
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error('Please give a valid port, for example: npm run host -- --port 8080')
  process.exit(1)
}

if (!existsSync('dist/index.html') || process.argv.includes('--rebuild')) {
  console.log('Building the site (first run only)...')
  await build({ logLevel: 'warn' })
}

const server = await preview({ preview: { host: true, port, strictPort: true, open: false } })

const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((net) => net && net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.'))
  .map((net) => `http://${net.address}:${port}/`)

console.log('')
console.log('Gift Exchange is running from this computer.')
console.log('')
console.log('Open it on THIS computer using a network address (not localhost), so the')
console.log('link you share works for other people:')
for (const url of addresses) console.log(`  ${url}`)
if (addresses.length === 0) console.log('  (no network connection found)')
console.log('')
console.log('Friends on the same Wi-Fi or network can then join with the link it gives you.')
console.log('For friends elsewhere, expose this address with a tunnel and open the tunnel')
console.log('address instead. See the README ("Host from your own computer").')
console.log('')
console.log('Press Ctrl+C to stop.')

process.on('SIGINT', async () => {
  await server.close()
  process.exit(0)
})