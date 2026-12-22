// Isolated, disposable MySQL 8 and the real Express app. Never reuse an existing DB.
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const net = require('node:net')
const { spawn, execFileSync } = require('node:child_process')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')
const { setTimeout: wait } = require('node:timers/promises')
const backend = require('node:module').createRequire(path.resolve(__dirname, '../backend/package.json'))
const mysql = backend('mysql2/promise')
const secret = () => randomBytes(24).toString('hex')
async function start(t) {
  const bin = process.env.MYSQLD_BIN || (process.platform === 'win32'
    ? 'C:/Program Files/MySQL/MySQL Server 8.0/bin/mysqld.exe' : 'mysqld')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'culin-ci-'))
  const init = path.join(dir, 'init.sql')
  const password = secret()
  let daemon, server, pool, control
  t.after(async () => {
    if (server) server.close()
    if (pool) await pool.end()
    if (daemon?.pid && daemon.exitCode === null) {
      if (control) await control.query('SHUTDOWN').catch(() => {})
      for (let i = 0; i < 80 && daemon.exitCode === null; i++) await wait(100)
      if (daemon.exitCode === null) { daemon.kill(); await once(daemon, 'exit') }
    }
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && /^culin-ci-\w+$/.test(path.basename(dir))) {
      // Windows can keep the data directory locked briefly after mysqld exits.
      await fs.promises.rm(dir, { recursive: true, force: true, maxRetries: 12, retryDelay: 200 })
    }
  })
  const args = ['--no-defaults', '--datadir=' + path.join(dir,'data'), '--console']
  execFileSync(bin, [...args, '--initialize-insecure'], {windowsHide:true, stdio:'pipe',timeout:60000})
  const socket = net.createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  socket.close()
  fs.writeFileSync(init, "ALTER USER 'root'@'localhost' IDENTIFIED BY '" + password + "';\n",{mode:0o600})
  daemon = spawn(bin, [...args,'--mysqlx=0','--bind-address=127.0.0.1','--port='+port,
    '--socket='+path.join(dir,'mysqld.sock'),'--init-file='+init,'--skip-log-bin',
    '--secure-file-priv=NULL','--innodb-flush-log-at-trx-commit=2'],{windowsHide:true,stdio:'ignore'})
  for (let i=0; i<140 && daemon.exitCode===null; i++) {
    try {
      control = await mysql.createConnection({host:'127.0.0.1', port, user:'root', password})
      break
    } catch { await wait(150) }
  }
  if (!control) throw Error('Private mysqld failed to start')
  fs.unlinkSync(init)
  delete process.env.VERCEL
  Object.assign(process.env, {NODE_ENV:'test', DB_HOST:'127.0.0.1', DB_USER:'root', DB_PASSWORD:password,
    DB_PORT:String(port), DB_NAME:'culin_ci', DB_SSL:'false', JWT_SECRET:secret(), GEMINI_API_KEY:'', GOOGLE_API_KEY:''})
  backend('dotenv').config = () => ({parsed:{}})
  await backend('./database/runner').runMigrations({seed:false, log:()=>{}})
  pool = backend('./src/config/database')
  await backend('./src/repositories/admin.repository').initTables()
  const sent = []
  const mail = backend('./src/services/email.service')
  mail.sendOtpEmail = mail.sendResetPasswordOtp = async (to, otp) => sent.push({to, otp:String(otp)})
  process.env.VERCEL='1'
  const app = backend('./server')
  delete process.env.VERCEL
  server = app.listen(0,'127.0.0.1')
  await once(server,'listening')
  const base='http://127.0.0.1:'+server.address().port
  const sql = async (...a) => (await pool.query(...a))[0]
  const token = user => backend('./src/services/jwt.service').generateToken(user)
  return {pool, sql, sent, base, token}
}
module.exports = {start,backend}
