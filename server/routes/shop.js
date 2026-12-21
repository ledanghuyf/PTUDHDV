/**
 * API mã giảm giá & nội dung trang
 *   GET    /api/coupons              - danh sách mã (Quản lý)
 *   GET    /api/coupons/check?code=  - khách kiểm tra một mã khi thanh toán (công khai)
 *   POST / PATCH /:id / DELETE /:id  - quản lý mã (Quản lý)
 *   GET    /api/settings             - nội dung trang (công khai)
 *   PATCH  /api/settings             - sửa nội dung trang (Quản lý)
 */
import { Router } from 'express';
import { DEFAULT_SETTINGS } from '../../src/js/config.js';
import { fromRow, insert, update } from '../db.js';
import { requireManager, newId, httpError } from '../auth.js';

const COUPON_TYPES = ['percent', 'fixed', 'freeship'];

function couponError(data, partial = false) {
    const has = key => !partial || key in data;
    if (has('code') && !/^[A-Z0-9_-]{3,30}$/.test(String(data.code || ''))) return 'Mã chỉ gồm chữ in hoa, số, - hoặc _ (3–30 ký tự).';
    if (has('type') && !COUPON_TYPES.includes(data.type)) return 'Loại mã không hợp lệ.';
    if (data.type === 'percent' && !(Number(data.value) > 0 && Number(data.value) <= 100)) return 'Giảm theo % phải từ 1 đến 100.';
    if (data.type === 'fixed' && !(Number(data.value) > 0)) return 'Vui lòng nhập giá trị giảm.';
    return '';
}

export function couponRoutes({ db }) {
    const router = Router();
    const getCoupon = async (column, value) => {
        const [rows] = await db.query(`SELECT * FROM coupons WHERE ${column} = ?`, [value]);
        return rows[0] ? fromRow('coupons', rows[0]) : null;
    };

    // Khách chỉ tra được đúng mã mình nhập, không xem được toàn bộ danh sách mã
    router.get('/check', async (req, res) => {
        const coupon = await getCoupon('code', String(req.query.code || '').trim().toUpperCase());
        if (!coupon) throw httpError(404, 'Mã giảm giá không tồn tại hoặc đã ngừng áp dụng.');
        res.json(coupon);
    });

    router.use(requireManager);

    router.get('/', async (req, res) => {
        const [rows] = await db.query('SELECT * FROM coupons ORDER BY code');
        res.json(rows.map(row => fromRow('coupons', row)));
    });

    router.post('/', async (req, res) => {
        const data = { ...req.body, code: String(req.body.code || '').trim().toUpperCase() };
        const error = couponError(data);
        if (error) throw httpError(400, error);
        if (await getCoupon('code', data.code)) throw httpError(409, `Mã ${data.code} đã tồn tại.`);
        const id = await insert(db, 'coupons', data, newId());
        res.status(201).json(await getCoupon('id', id));
    });

    router.patch('/:id', async (req, res) => {
        const error = couponError(req.body, true);
        if (error) throw httpError(400, error);
        if (!(await getCoupon('id', req.params.id))) throw httpError(404, 'Không tìm thấy mã giảm giá.');
        await update(db, 'coupons', req.params.id, req.body);
        res.json(await getCoupon('id', req.params.id));
    });

    router.delete('/:id', async (req, res) => {
        const coupon = await getCoupon('id', req.params.id);
        if (!coupon) throw httpError(404, 'Không tìm thấy mã giảm giá.');
        await db.query('DELETE FROM coupons WHERE id = ?', [req.params.id]);
        res.json(coupon);
    });
    return router;
}

/** Đọc bảng settings thành một đối tượng { announcement, heroTitle, shippingFee, ... } */
export async function readSettings(db) {
    const [rows] = await db.query('SELECT name, value FROM settings');
    return Object.fromEntries(rows.map(row => [row.name, JSON.parse(row.value)]));
}

export function settingsRoutes({ db }) {
    const router = Router();

    router.get('/', async (req, res) => res.json(await readSettings(db)));

    router.patch('/', requireManager, async (req, res) => {
        // Chỉ nhận các khóa có trong DEFAULT_SETTINGS, giữ đúng kiểu (số / mảng chữ / chữ)
        const entries = Object.entries(req.body).filter(([key]) => key in DEFAULT_SETTINGS).map(([key, value]) => {
            const fallback = DEFAULT_SETTINGS[key];
            if (typeof fallback === 'number') {
                if (!Number.isInteger(Number(value)) || Number(value) < 0) throw httpError(400, 'Phí ship và ngưỡng freeship phải là số nguyên không âm.');
                return [key, Number(value)];
            }
            if (Array.isArray(fallback)) return [key, (Array.isArray(value) ? value : []).map(String).slice(0, 20)];
            return [key, String(value ?? '').slice(0, 500)];
        });
        for (const [name, value] of entries) {
            await db.query('INSERT INTO settings (name, value) VALUES (?, ?) ON DUPLICATE KEY UPDATE value = VALUES(value)',
                [name, JSON.stringify(value)]);
        }
        res.json(await readSettings(db));
    });
    return router;
}
