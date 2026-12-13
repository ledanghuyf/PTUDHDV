/**
 * API tài khoản
 *   POST /api/auth/register  - đăng ký khách hàng        → { token, user }
 *   POST /api/auth/login     - đăng nhập email/SĐT/tên TK → { token, user }
 *   POST /api/auth/google    - đăng nhập bằng Google      → { token, user }
 *   GET  /api/auth/me        - tài khoản đang đăng nhập
 *   PATCH /api/auth/me       - tự sửa họ tên, email, SĐT; đổi mật khẩu (phải nhập mật khẩu hiện tại)
 *   GET  /api/users          - danh sách tài khoản (Quản lý)
 *   PATCH /api/users/:id     - cấp / gỡ quyền quản lý (Quản lý)
 */
import { Router } from 'express';
import { passwordError } from '../../src/js/auth.js';
import { insert, update } from '../db.js';
import { ROLES, hashPassword, verifyPassword, publicUser, randomSalt, newId, requireUser, requireManager, httpError } from '../auth.js';

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
const MAX_LOGIN_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;
export const normalizePhone = value => String(value || '').replace(/\D/g, '').replace(/^84(?=\d{9,10}$)/, '0');
const nameError = name => !name || name.length > 80 ? 'Vui lòng nhập họ và tên (tối đa 80 ký tự).' : '';
const emailError = email => !EMAIL_RE.test(email) || email.length > 100 ? 'Email không hợp lệ.' : '';
const phoneError = phone => !/^0\d{9,10}$/.test(phone) ? 'Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.' : '';

export function authRoutes({ db, tokens, verifyGoogle }) {
    const router = Router();
    const findUserBy = async (column, value) => (await db.query(`SELECT * FROM users WHERE ${column} = ?`, [value]))[0][0] || null;
    const loggedIn = (res, user, status = 200) => res.status(status).json({ token: tokens.sign(user), user: publicUser(user) });

    router.post('/register', async (req, res) => {
        const name = String(req.body.name || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const phone = normalizePhone(req.body.phone);
        const password = String(req.body.password || '');
        const error = nameError(name) || emailError(email) || phoneError(phone) || passwordError(password);
        if (error) throw httpError(400, error);
        if (await findUserBy('email', email)) throw httpError(409, 'Email này đã được đăng ký. Bạn đăng nhập nhé!');
        if (await findUserBy('phone', phone)) throw httpError(409, 'Số điện thoại này đã được đăng ký.');

        const salt = randomSalt();
        // Đăng ký chỉ tạo khách hàng; quyền quản lý do Quản lý cấp
        const id = await insert(db, 'users', {
            name, email, phone, role: ROLES.CUSTOMER, salt, passwordHash: await hashPassword(password, salt), createdAt: new Date(),
        }, newId());
        loggedIn(res, await findUserBy('id', id), 201);
    });

    // Chống dò mật khẩu: sai 5 lần trong 15 phút (theo tài khoản + IP) thì tạm khóa đăng nhập.
    // Lưu ý: đếm trong bộ nhớ server (mất khi khởi động lại, không dùng chung nhiều server), đủ cho 1 server.
    const loginFails = new Map(); // khóa → { count, until }

    router.post('/login', async (req, res) => {
        const value = String(req.body.identifier || '').trim();
        const failKey = `${req.ip}|${value.toLowerCase()}`;
        const now = Date.now();
        const record = loginFails.get(failKey);
        if (record && record.until > now && record.count >= MAX_LOGIN_FAILS) {
            const minutes = Math.ceil((record.until - now) / 60000);
            throw httpError(429, `Bạn nhập sai quá nhiều lần, vui lòng thử lại sau ${minutes} phút.`);
        }
        const phone = normalizePhone(value);
        const [rows] = await db.query(
            'SELECT * FROM users WHERE email = ? OR username = ? OR (phone = ? AND LENGTH(?) >= 10) LIMIT 1',
            [value.toLowerCase(), value, phone, phone]);
        const user = rows[0];
        if (user && !user.passwordHash && user.googleId) {
            throw httpError(400, 'Tài khoản này được tạo bằng Google, bạn bấm nút "Đăng nhập với Google" nhé.');
        }
        if (!(await verifyPassword(req.body.password || '', user))) {
            const active = record && record.until > now ? record : { count: 0 };
            loginFails.set(failKey, { count: active.count + 1, until: now + LOCK_MS });
            if (loginFails.size > 10000) { // dọn các lượt đã hết hạn để bộ nhớ không phình mãi
                for (const [key, item] of loginFails) if (item.until <= now) loginFails.delete(key);
            }
            throw httpError(401, 'Sai tài khoản hoặc mật khẩu.');
        }
        loginFails.delete(failKey);
        loggedIn(res, user);
    });

    // Google đã xác minh → tìm theo googleId, rồi theo email (liên kết tài khoản có sẵn), không có thì tạo mới
    router.post('/google', async (req, res) => {
        const profile = await verifyGoogle(req.body.credential);
        let user = await findUserBy('googleId', profile.googleId) || await findUserBy('email', profile.email);
        if (!user) {
            const id = await insert(db, 'users', {
                name: profile.name, email: profile.email, role: ROLES.CUSTOMER, googleId: profile.googleId, createdAt: new Date(),
            }, newId());
            return loggedIn(res, await findUserBy('id', id), 201);
        }
        if (user.googleId && user.googleId !== profile.googleId) throw httpError(409, 'Email này đã liên kết với một tài khoản Google khác.');
        if (!user.googleId) {
            await update(db, 'users', user.id, { googleId: profile.googleId });
            user = await findUserBy('id', user.id);
        }
        loggedIn(res, user);
    });

    router.get('/me', requireUser, (req, res) => res.json(publicUser(req.user)));

    // Tài khoản Google chưa có mật khẩu thì đặt mới được ngay; đã có thì phải nhập đúng mật khẩu hiện tại
    router.patch('/me', requireUser, async (req, res) => {
        const user = req.user;
        const name = String(req.body.name ?? user.name).trim();
        const email = String(req.body.email ?? user.email ?? '').trim().toLowerCase();
        const phone = normalizePhone(req.body.phone ?? user.phone);
        const newPassword = String(req.body.newPassword || '');
        const error = nameError(name) || (email && emailError(email)) || (phone && phoneError(phone))
            || (!email && !phone && !user.username ? 'Cần giữ lại email hoặc số điện thoại để đăng nhập.' : '')
            || (newPassword && passwordError(newPassword));
        if (error) throw httpError(400, error);
        const takenBy = async (column, value) =>
            Boolean(value) && (await db.query(`SELECT id FROM users WHERE ${column} = ? AND id <> ?`, [value, user.id]))[0].length > 0;
        if (await takenBy('email', email)) throw httpError(409, 'Email này đã được tài khoản khác sử dụng.');
        if (await takenBy('phone', phone)) throw httpError(409, 'Số điện thoại này đã được tài khoản khác sử dụng.');

        const changes = { name, email, phone };
        if (newPassword) {
            // 400 chứ không phải 401: trình duyệt gặp 401 sẽ tự đăng xuất
            if (user.passwordHash && !(await verifyPassword(req.body.currentPassword || '', user))) throw httpError(400, 'Mật khẩu hiện tại không đúng.');
            changes.salt = randomSalt();
            changes.passwordHash = await hashPassword(newPassword, changes.salt);
        }
        await update(db, 'users', user.id, changes);
        res.json(publicUser(await findUserBy('id', user.id)));
    });
    return router;
}

export function userRoutes({ db }) {
    const router = Router();
    router.use(requireManager);

    router.get('/', async (req, res) => {
        const [rows] = await db.query('SELECT * FROM users ORDER BY createdAt');
        res.json(rows.map(publicUser));
    });

    router.patch('/:id', async (req, res) => {
        const { role } = req.body;
        if (!Object.values(ROLES).includes(role)) throw httpError(400, 'Vai trò không hợp lệ.');
        if (req.params.id === req.user.id) throw httpError(400, 'Không thể tự đổi quyền của chính mình.');
        if (!(await update(db, 'users', req.params.id, { role }))) throw httpError(404, 'Không tìm thấy tài khoản.');
        const [rows] = await db.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
        res.json(publicUser(rows[0]));
    });
    return router;
}
