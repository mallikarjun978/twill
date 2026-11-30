#!/usr/bin/env node
/**
 * TWILL service supervisor.
 *
 * Keeps the game server (and its public tunnel) alive on its own, so the link
 * works after Freebuff is closed. Start it with `scripts\start-twill.ps1` or let
 * the Windows logon task from `scripts\install-service.ps1` do it.
 *
 *   node scripts/twill-service.mjs
 *
 * What it does:
 *   - runs the Fastify/Socket.IO server from server/src on 127.0.0.1:3101
 *   - restarts it whenever it exits or stops answering /api/health
 *   - runs `cloudflared tunnel --url` for that port and records the public URL
 *   - restarts the tunnel if it dies, and rewrites the URL file when it changes
 *
 * Files it keeps in twill/.runtime:
 *   public-url.txt       current public link
 *   twill-service.log    everything the server and tunnel print
 *   cloudflared.exe      the tunnel binary (downloaded if missing)
 *   service.pid          the running supervisor
 */
import { execFileSync, spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '..')
const serverDir = path.join(root, 'server')
const runtimeDir = path.join(root, '.runtime')
const logFile = path.join(runtimeDir, 'twill-service.log')
const urlFile = path.join(runtimeDir, 'public-url.txt')
const pidFile = path.join(runtimeDir, 'service.pid')
const tunnelBinary = path.join(runtimeDir, 'cloudflared.exe')
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs')

const PORT = Number(process.env.TWILL_PORT || 3101)
const HOST = '127.0.0.1'
const LOCAL = `http://${HOST}:${PORT}`
const CLOUDFLARED_URL =
  'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe'

mkdirSync(runtimeDir, { recursive: true })

/** Keep the log from growing without bound: one rollover at 4 MB. */
function rotateLog() {
  try {
    if (existsSync(logFile) && statSync(logFile).size > 4 * 1024 * 1024) {
      renameSync(logFile, `${logFile}.1`)
    }
  } catch {
    /* a locked log just keeps growing; never crash the supervisor over it */
  }
}

function log(scope, message) {
  const stamp = new Date().toISOString()
  const line = `${stamp} [${scope}] ${message}\n`
  process.stdout.write(line)
  try {
    appendFileSync(logFile, line)
  } catch {
    /* ignore */
  }
}

function pipeLines(stream, scope) {
  let buffer = ''
  stream.setEncoding('utf8')
  stream.on('data', (chunk) => {
    buffer += chunk
    let index
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trimEnd()
      buffer = buffer.slice(index + 1)
      if (line) log(scope, line)
    }
  })
}

function health() {
  return new Promise((resolve) => {
    const request = http.get(`${LOCAL}/api/health`, { timeout: 2500 }, (response) => {
      response.resume()
      resolve(response.statusCode === 200)
    })
    request.on('timeout', () => {
      request.destroy()
      resolve(false)
    })
    request.on('error', () => resolve(false))
  })
}

/** Is the public link actually reachable from the internet right now? */
function publicHealth(url) {
  return new Promise((resolve) => {
    const request = https.get(`${url}/api/health`, { timeout: 10000 }, (response) => {
      response.resume()
      resolve(response.statusCode === 200)
    })
    request.on('timeout', () => {
      request.destroy()
      resolve(false)
    })
    request.on('error', () => resolve(false))
  })
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function download(url, destination) {
  return new Promise((resolve, reject) => {
    const follow = (target, hops) => {
      if (hops > 8) {
        reject(new Error('too many redirects'))
        return
      }
      https
        .get(target, { headers: { 'user-agent': 'twill-service' } }, (response) => {
          if (
            response.statusCode &&
            response.statusCode >= 300 &&
            response.statusCode < 400 &&
            response.headers.location
          ) {
            response.resume()
            follow(new URL(response.headers.location, target).toString(), hops + 1)
            return
          }
          if (response.statusCode !== 200) {
            response.resume()
            reject(new Error(`HTTP ${response.statusCode}`))
            return
          }
          const partial = `${destination}.part`
          const out = createWriteStream(partial)
          response.pipe(out)
          out.on('error', reject)
          out.on('finish', () => {
            out.close(() => {
              renameSync(partial, destination)
              resolve()
            })
          })
        })
        .on('error', reject)
    }
    follow(url, 0)
  })
}

async function ensureTunnelBinary() {
  if (existsSync(tunnelBinary)) return true
  const candidates = [
    process.env.CLOUDFLARED_PATH,
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'cloudflared.exe'),
    path.join(os.tmpdir(), 'cloudflared.exe'),
    path.join(process.env.ProgramFiles || '', 'cloudflared', 'cloudflared.exe'),
  ].filter(Boolean)
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue
    try {
      const bytes = readFileSync(candidate)
      writeFileSync(tunnelBinary, bytes)
      log('service', `copied cloudflared from ${candidate}`)
      return true
    } catch (error) {
      log('service', `could not copy ${candidate}: ${error.message}`)
    }
  }
  try {
    log('service', 'downloading cloudflared')
    await download(CLOUDFLARED_URL, tunnelBinary)
    log('service', 'cloudflared downloaded')
    return true
  } catch (error) {
    log('service', `cloudflared download failed: ${error.message}`)
    return false
  }
}

let serverProc = null
let tunnelProc = null
let tunnelRestartTimer = null
let serverBackoff = 2000
let tunnelBackoff = 4000
let publicUrl = existsSync(urlFile) ? readFileSync(urlFile, 'utf8').trim() || null : null
let shuttingDown = false

function startServer() {
  if (shuttingDown || serverProc) return
  log('service', `starting TWILL server on ${LOCAL}`)
  serverProc = spawn(process.execPath, [tsxCli, 'src/index.ts'], {
    cwd: serverDir,
    env: { ...process.env, HOST, PORT: String(PORT), NODE_ENV: 'production' },
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  })
  pipeLines(serverProc.stdout, 'server')
  pipeLines(serverProc.stderr, 'server')
  serverProc.on('error', (error) => log('server', `spawn error: ${error.message}`))
  serverProc.on('exit', async (code, signal) => {
    const proc = serverProc
    serverProc = null
    if (proc) proc.removeAllListeners('exit')
    log('server', `exited (code=${code} signal=${signal})`)
    if (shuttingDown) return
    // Another instance may already hold the port (a manual `npm start`, or a
    // child that outlived its wrapper). Leave it alone: the monitor loop starts
    // our own server again only if nothing answers.
    if (await health()) {
      log('server', 'another process answers on the port; leaving it to serve')
      return
    }
    const wait = serverBackoff
    serverBackoff = Math.min(serverBackoff * 2, 30000)
    setTimeout(() => {
      if (!shuttingDown) startServer()
    }, wait)
  })
}

function notePublicUrl(text) {
  const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)
  if (!match) return
  const found = match[0]
  if (found === publicUrl) return
  publicUrl = found
  try {
    writeFileSync(urlFile, `${found}\n`)
  } catch {
    /* ignore */
  }
  log('service', `public link: ${found}`)
}

function startTunnel() {
  if (shuttingDown || tunnelProc) return
  log('service', 'starting cloudflared tunnel')
  if (tunnelRestartTimer) {
    clearTimeout(tunnelRestartTimer)
    tunnelRestartTimer = null
  }
  tunnelProc = spawn(
    tunnelBinary,
    [
      'tunnel',
      '--url',
      LOCAL,
      '--no-autoupdate',
      // This network drops outbound UDP/QUIC and IPv6 constantly (the log shows
      // "wsasendto ... unreachable network"), so QUIC kept re-registering and
      // every reconnect kicked the players out. HTTP/2 over TCP on IPv4 holds
      // one stable connection instead.
      '--protocol',
      'http2',
      '--edge-ip-version',
      '4',
      '--loglevel',
      'info',
    ],
    { cwd: runtimeDir, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  )
  const scan = (stream, scope) => {
    let buffer = ''
    stream.setEncoding('utf8')
    stream.on('data', (chunk) => {
      buffer += chunk
      notePublicUrl(buffer)
      let index
      while ((index = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, index).trimEnd()
        buffer = buffer.slice(index + 1)
        if (line) log(scope, line)
      }
    })
  }
  scan(tunnelProc.stdout, 'tunnel')
  scan(tunnelProc.stderr, 'tunnel')
  tunnelProc.on('error', (error) => log('tunnel', `spawn error: ${error.message}`))
  tunnelProc.on('exit', (code, signal) => {
    tunnelProc = null
    log('tunnel', `exited (code=${code} signal=${signal})`)
    if (shuttingDown) return
    // A watchdog restart already queued the next start; do not start twice.
    if (tunnelRestartTimer) return
    const wait = tunnelBackoff
    tunnelBackoff = Math.min(tunnelBackoff * 2, 60000)
    tunnelRestartTimer = setTimeout(() => {
      tunnelRestartTimer = null
      if (!shuttingDown) startTunnel()
    }, wait)
  })
}

/**
 * A cloudflared process can stay alive while its edge connection is wedged, so
 * the public link answers nothing even though the local game is fine. Replace
 * the tunnel in that case: the URL changes, but the game comes back.
 */
function restartTunnel(reason) {
  if (shuttingDown) return
  const stale = tunnelProc
  tunnelProc = null
  log('service', `tunnel is down from the internet (${reason}); restarting it`)
  try {
    if (stale) stale.kill()
  } catch {
    /* ignore */
  }
  if (!tunnelRestartTimer) {
    tunnelRestartTimer = setTimeout(() => {
      tunnelRestartTimer = null
      if (!shuttingDown) startTunnel()
    }, 2000)
  }
}

/**
 * Windows: free the port from a stale process. tsx runs the app in a child, so a
 * wrapper that died can leave the real listener behind holding the socket.
 */
function killPortHolder() {
  try {
    const out = execFileSync('netstat', ['-ano'], { encoding: 'utf8', windowsHide: true })
    const pids = new Set()
    for (const line of out.split(/\r?\n/)) {
      const match = line.trim().match(/^TCP\s+127\.0\.0\.1:(\d+)\s+\S+\s+LISTENING\s+(\d+)$/)
      if (match && Number(match[1]) === PORT) pids.add(Number(match[2]))
    }
    for (const pid of pids) {
      if (pid === process.pid) continue
      log('server', `clearing stale process ${pid} from port ${PORT}`)
      try {
        execFileSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true })
      } catch {
        /* already gone */
      }
    }
  } catch (error) {
    log('server', `could not inspect port ${PORT}: ${error.message}`)
  }
}

let healthMisses = 0
let urlMisses = 0
let tick = 0

async function monitor() {
  while (!shuttingDown) {
    const answered = await health()
    if (answered) {
      healthMisses = 0
      serverBackoff = 2000
      if (!tunnelProc) {
        const ready = await ensureTunnelBinary()
        if (ready) {
          tunnelBackoff = 4000
          startTunnel()
        }
      } else if (publicUrl && tick % 6 === 0) {
        // Roughly every 30 s: is the public link still serving? Eight misses in
        // a row (~4 min) means the tunnel is wedged, not just reconnecting.
        if (await publicHealth(publicUrl)) {
          urlMisses = 0
        } else {
          urlMisses += 1
          log('service', `public link missed a check (${urlMisses}/8): ${publicUrl}`)
          if (urlMisses >= 8) {
            urlMisses = 0
            restartTunnel('8 failed public checks')
          }
        }
      }
    } else if (serverProc) {
      // The wrapper can be alive while the app behind it is wedged. Give it one
      // grace check, then replace it.
      healthMisses += 1
      if (healthMisses >= 2) {
        healthMisses = 0
        const stale = serverProc
        serverProc = null
        log('server', 'stopped answering /api/health; restarting it')
        try {
          stale.kill()
        } catch {
          /* ignore */
        }
        killPortHolder()
      }
    } else {
      healthMisses = 0
      killPortHolder()
      startServer()
    }
    tick += 1
    await sleep(5000)
  }
}

function shutdown(code = 0) {
  if (shuttingDown) return
  shuttingDown = true
  log('service', 'shutting down')
  for (const proc of [tunnelProc, serverProc]) {
    if (!proc) continue
    try {
      proc.kill()
    } catch {
      /* ignore */
    }
  }
  try {
    if (existsSync(pidFile) && readFileSync(pidFile, 'utf8').trim() === String(process.pid)) {
      unlinkSync(pidFile)
    }
  } catch {
    /* ignore */
  }
  setTimeout(() => process.exit(code), 500)
}

function claimLock() {
  try {
    if (existsSync(pidFile)) {
      const other = Number(readFileSync(pidFile, 'utf8').trim())
      if (Number.isInteger(other) && other > 0 && other !== process.pid) {
        let alive = false
        try {
          process.kill(other, 0)
          alive = true
        } catch {
          alive = false
        }
        if (alive) {
          log('service', `supervisor ${other} is already running; this one exits`)
          process.exit(0)
        }
      }
    }
    writeFileSync(pidFile, String(process.pid))
    return true
  } catch (error) {
    log('service', `could not claim lock: ${error.message}`)
    return false
  }
}

rotateLog()
if (!claimLock()) process.exit(1)
if (!existsSync(tsxCli)) {
  log('service', `missing ${tsxCli} - run "npm install" in twill first`)
  process.exit(1)
}
if (publicUrl) log('service', `last known public link: ${publicUrl}`)
log('service', `supervisor ${process.pid} started for ${root}`)
process.on('SIGINT', () => shutdown(0))
process.on('SIGTERM', () => shutdown(0))
process.on('SIGHUP', () => shutdown(0))

// Start the server straight away; the monitor loop keeps both halves honest.
startServer()
monitor()
