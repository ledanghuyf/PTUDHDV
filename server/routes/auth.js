/**
 * API tài khoản
 *   POST /api/auth/register  - đăng ký khách hàng        → { token, user }
 *   POST /api/auth/login     - đăng nhập email/SĐT/tên TK → { token, user }
 *   POST /api/auth/google    - đăng nhập bằng Google      → { token, user }
 *   GET  /api/auth/me        - tài khoản đang đăng nhập
 *   GET  /api/users          - danh sách tài khoản (Quản lý)
 *   PATCH /api/users/:id     - cấp / gỡ quyền quản lý (Quản lý)
 */
import { Router } from 'express';
import { passwordError } from '../../src/js/auth.js';
import { insert, update } from '../db.js';
import { ROLES, hashPassword, verifyPassword, publicUser, randomSalt, newId, requireUser, requireManager, httpError } from '../auth.js';

const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
export const normalizePhone = value => String(value || '').replace(/\D/g, '').replace(/^84(?=\d{9,10}$)/, '0');

export function authRoutes({ db, tokens, verifyGoogle }) {
    const router = Router();
    const findUserBy = async (column, value) => (await db.query(`SELECT * FROM users WHERE ${column} = ?`, [value]))[0][0] || null;
    const loggedIn = (res, user, status = 200) => res.status(status).json({ token: tokens.sign(user), user: publicUser(user) });

    router.post('/register', async (req, res) => {
        const name = String(req.body.name || '').trim();
        const email = String(req.body.email || '').trim().toLowerCase();
        const phone = normalizePhone(req.body.phone);
        const password = String(req.body.password || '');
        const error = !name || name.length > 80 ? 'Vui lòng nhập họ và tên (tối đa 80 ký tự).'
            : !EMAIL_RE.test(email) || email.length > 100 ? 'Email không hợp lệ.'
            : !/^0\d{9,10}$/.test(phone) ? 'Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.'
            : passwordError(password);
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

    router.post('/login', async (req, res) => {
        const value = String(req.body.identifier || '').trim();
        const phone = normalizePhone(value);
        const [rows] = await db.query(
            'SELECT * FROM users WHERE email = ? OR username = ? OR (phone = ? AND LENGTH(?) >= 10) LIMIT 1',
            [value.toLowerCase(), value, phone, phone]);
        const user = rows[0];
        if (user && !user.passwordHash && user.googleId) {
            throw httpError(400, 'Tài khoản này được tạo bằng Google, bạn bấm nút "Đăng nhập với Google" nhé.');
        }
        if (!(await verifyPassword(req.body.password || '', user))) throw httpError(401, 'Sai tài khoản hoặc mật khẩu.');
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
