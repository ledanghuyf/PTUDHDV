/**
 * Auth Module (server) - Băm mật khẩu, cấp/kiểm tra token JWT, phân quyền, xác minh đăng nhập Google
 */
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import jwt from 'jsonwebtoken';
import { fromRow } from './db.js';

const pbkdf2 = promisify(crypto.pbkdf2);
const PBKDF2_ITERATIONS = 100000;   // giữ đúng thông số cũ để mật khẩu đã tạo vẫn đăng nhập được
const TOKEN_TTL = '7d';

export const ROLES = { CUSTOMER: 'customer', MANAGER: 'manager' };

export const randomSalt = () => crypto.randomBytes(16).toString('hex');
export const newId = () => crypto.randomBytes(8).toString('base64url');

/** Băm mật khẩu bằng PBKDF2-SHA256 (muối là chuỗi hex của từng tài khoản) */
export async function hashPassword(password, salt) {
    return (await pbkdf2(String(password), String(salt), PBKDF2_ITERATIONS, 32, 'sha256')).toString('hex');
}

export async function verifyPassword(password, user) {
    if (!user?.salt || !user?.passwordHash) return false;
    const hash = Buffer.from(await hashPassword(password, user.salt), 'hex');
    const expected = Buffer.from(user.passwordHash, 'hex');
    return hash.length === expected.length && crypto.timingSafeEqual(hash, expected);
}

/** Thông tin tài khoản được phép trả về trình duyệt (không có muối, mã băm) */
export function publicUser(row) {
    const { id, username, name, email, phone, role, googleId, passwordHash, createdAt } = fromRow('users', row);
    return { id, username, name, email, phone, role, hasGoogle: Boolean(googleId), hasPassword: Boolean(passwordHash), createdAt };
}

// ===== Token =====

export function createTokenService(secret) {
    return {
        sign: user => jwt.sign({ sub: user.id, role: user.role }, secret, { expiresIn: TOKEN_TTL }),
        verify: token => jwt.verify(token, secret),
    };
}

/**
 * Middleware đọc token (header Authorization: Bearer ...) và tải tài khoản mới nhất từ CSDL vào req.user.
 * Tải lại từ CSDL để quyền bị gỡ có hiệu lực ngay, không đợi token hết hạn.
 * Token hỏng/hết hạn không chặn API công khai (xem sản phẩm, đặt hàng...), chỉ ghi lại lỗi cho requireUser/requireManager.
 */
export function readUser(db, tokens) {
    return async (req, res, next) => {
        const header = req.get('authorization') || '';
        if (!header.startsWith('Bearer ')) return next();
        let payload;
        try {
            payload = tokens.verify(header.slice(7));
        } catch {
            req.authError = 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.';
            return next();
        }
        const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [payload.sub]);
        if (rows[0]) req.user = rows[0];
        else req.authError = 'Tài khoản không còn tồn tại, vui lòng đăng nhập lại.';
        next();
    };
}

export function requireUser(req, res, next) {
    if (!req.user) return res.status(401).json({ error: req.authError || 'Vui lòng đăng nhập.' });
    next();
}

export function requireManager(req, res, next) {
    if (!req.user) return res.status(401).json({ error: req.authError || 'Vui lòng đăng nhập bằng tài khoản Quản lý.' });
    if (req.user.role !== ROLES.MANAGER) return res.status(403).json({ error: 'Tài khoản của bạn không có quyền quản lý.' });
    next();
}

// ===== Đăng nhập Google =====

/**
 * Xác minh ID token Google bằng endpoint tokeninfo của Google (Google kiểm chữ ký),
 * rồi kiểm tra token được cấp cho đúng Client ID của cửa hàng, còn hạn, email đã xác minh.
 * @returns {Promise<{googleId: string, email: string, name: string}>}
 */
export async function verifyGoogleCredential(credential, clientId, fetchImpl = fetch) {
    if (!clientId) throw httpError(503, 'Cửa hàng chưa cấu hình đăng nhập Google.');
    const response = await fetchImpl(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential))}`)
        .catch(() => null);
    if (!response) throw httpError(502, 'Không kết nối được tới Google, vui lòng thử lại.');
    if (!response.ok) throw httpError(401, 'Phản hồi đăng nhập Google không hợp lệ.');
    const claims = await response.json();
    if (claims.aud !== clientId || !['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) {
        throw httpError(401, 'Phản hồi đăng nhập Google không dành cho trang này.');
    }
    if (!(Number(claims.exp) > Date.now() / 1000)) throw httpError(401, 'Phiên đăng nhập Google đã hết hạn, vui lòng thử lại.');
    if (!claims.sub || !claims.email || String(claims.email_verified) !== 'true') throw httpError(401, 'Email Google chưa được xác minh.');
    const email = String(claims.email).toLowerCase();
    return { googleId: String(claims.sub), email, name: String(claims.name || email.split('@')[0]).slice(0, 80) };
}

/** Lỗi kèm mã HTTP để middleware xử lý lỗi trả về đúng mã */
export function httpError(status, message) {
    return Object.assign(new Error(message), { status });
}
