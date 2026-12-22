const { createHash, createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const pool = require('../config/database');
const jwt = require('./jwt.service');

const cookieName = 'culinshare_session';
const idleSeconds = 30 * 24 * 60 * 60;
const hash = value => createHash('sha256').update(value).digest('hex');
const secret = () => randomBytes(32).toString('hex');
const mac = (id, value) => createHmac('sha256', process.env.JWT_SECRET)
    .update(`culinshare-session:${id}:${value}`).digest('hex');
const equal = (left, right) => timingSafeEqual(Buffer.from(left, 'hex'), Buffer.from(right, 'hex'));
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL), sameSite: 'strict', path: '/api/auth' });
const fail = (statusCode = 401) => Object.assign(new Error('Phiên đăng nhập không còn hiệu lực.'), { statusCode });

function readCookie(req) {
    const cookies = (req.headers.cookie || '').split(';').map(value => value.trim());
    const cookie = cookies.find(value => value.startsWith(cookieName + '='));
    const match = /^([a-f0-9]{32})\.([a-f0-9]{64})\.([a-f0-9]{64})$/.exec(cookie?.slice(cookieName.length + 1) || '');
    if (!match || !equal(match[3], mac(match[1], match[2]))) return null;
    return { id: match[1], tokenHash: hash(match[2]) };
}

function setCookie(res, id, value, remember) {
    res.cookie(cookieName, `${id}.${value}.${mac(id, value)}`, {
        ...cookieOptions(),
        ...(remember ? { maxAge: idleSeconds * 1000 } : {}),
    });
}

async function getSession(id) {
    const [[row]] = await pool.query(`
        SELECT s.*, u.role, u.password_hash,
            TIMESTAMPDIFF(SECOND, s.rotated_at, UTC_TIMESTAMP()) AS rotation_age
        FROM auth_sessions s JOIN users u ON u.id = s.user_id
        WHERE s.id = ? AND s.expires_at > UTC_TIMESTAMP() AND u.is_verified = 1
    `, [id]);
    if (!row || row.credential_hash !== hash(row.password_hash)) throw fail();
    return row;
}

async function issue(res, user, passwordHash, remember) {
    const id = randomBytes(16).toString('hex');
    const value = secret();
    await pool.query(`
        INSERT INTO auth_sessions (id, user_id, token_hash, credential_hash, remember, expires_at)
        VALUES (?, ?, ?, ?, ?, TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP()))
    `, [id, user.id, hash(value), hash(passwordHash), remember, idleSeconds]);
    setCookie(res, id, value, remember);
    return jwt.generateToken(user, id);
}

async function refresh(req, res) {
    const credential = readCookie(req);
    if (!credential) throw fail();
    let access;
    try {
        const authorization = /^Bearer (\S+)$/.exec(req.headers.authorization || '');
        access = jwt.verifySessionToken(authorization?.[1]);
    } catch {
        throw fail();
    }
    if (access.sid !== credential.id) throw fail();
    const row = await getSession(credential.id);
    if (access.id !== row.user_id) throw fail();
    if (!equal(row.token_hash, credential.tokenHash)) {
        if (row.rotation_age !== null && row.rotation_age < 10) throw fail(409);
        await pool.query('DELETE FROM auth_sessions WHERE id = ? AND token_hash = ?', [credential.id, row.token_hash]);
        throw fail();
    }
    const value = secret();
    const [result] = await pool.query(`
        UPDATE auth_sessions SET token_hash = ?, rotated_at = UTC_TIMESTAMP(),
            expires_at = TIMESTAMPADD(SECOND, ?, UTC_TIMESTAMP())
        WHERE id = ? AND token_hash = ? AND expires_at > UTC_TIMESTAMP()
    `, [hash(value), idleSeconds, credential.id, credential.tokenHash]);
    if (!result.affectedRows) throw fail(409);
    setCookie(res, credential.id, value, row.remember);
    return jwt.generateToken({ id: row.user_id, role: row.role }, credential.id);
}

async function revoke(req, res) {
    const credential = readCookie(req);
    if (credential) await pool.query('DELETE FROM auth_sessions WHERE id = ?', [credential.id]);
    res.clearCookie(cookieName, cookieOptions());
}

async function verifyAccess(decoded) {
    if (!decoded.sid) return decoded;
    const row = await getSession(decoded.sid);
    if (row.user_id !== decoded.id) throw fail();
    return { ...decoded, role: row.role };
}

module.exports = { issue, refresh, revoke, verifyAccess };
