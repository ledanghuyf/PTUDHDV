/**
 * API đơn hàng
 *   POST  /api/orders                     - đặt hàng (khách vãng lai hoặc đã đăng nhập)
 *   GET   /api/orders                     - Quản lý: tất cả đơn; khách hàng: đơn của mình
 *   GET   /api/orders/lookup?code=&phone= - tra cứu đơn bằng mã đơn + số điện thoại (công khai)
 *   GET   /api/orders/:id                 - xem một đơn (id ngẫu nhiên, khó đoán; dùng cho trang "Đặt hàng thành công")
 *   PATCH /api/orders/:id                 - Quản lý: duyệt / hủy / đã giao; khách: chỉ đánh dấu đã gửi email
 */
import { Router } from 'express';
import { calcTotals, couponError } from '../../src/js/pricing.js';
import { DEFAULT_SETTINGS } from '../../src/js/config.js';
import { fromRow, insert, update } from '../db.js';
import { ROLES, requireUser, newId, httpError } from '../auth.js';
import { normalizePhone } from './auth.js';
import { readSettings } from './shop.js';

export const ORDER_STATUS = { PENDING: 'Chờ duyệt', SHIPPING: 'Đang giao hàng', DONE: 'Đã giao', CANCELLED: 'Đã hủy' };
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
// Trường Quản lý được sửa khi xử lý đơn
const MANAGER_FIELDS = ['status', 'paymentStatus', 'stockApplied', 'emailSent', 'approvedAt', 'cancelledAt', 'deliveredAt'];

/** Dòng orders + order_items → đơn hàng đúng định dạng web dùng ({ customerInfo, items, ... }) */
function toOrder(row, itemRows) {
    const { customerName, customerPhone, customerEmail, address, addressDetail, note, ...rest } = fromRow('orders', row);
    return {
        ...rest,
        customerInfo: { name: customerName, phone: customerPhone, email: customerEmail || '', address, addressDetail: addressDetail ?? null, note: note || '' },
        items: itemRows.map(i => ({ id: i.productId === null ? null : String(i.productId), name: i.name, price: i.price, quantity: i.quantity })),
    };
}

/** Tải đơn kèm sản phẩm trong đơn (2 câu truy vấn cho cả danh sách) */
async function loadOrders(db, where = '', params = []) {
    const [rows] = await db.query(`SELECT * FROM orders ${where} ORDER BY timestamp DESC`, params);
    if (!rows.length) return [];
    const [items] = await db.query('SELECT * FROM order_items WHERE orderId IN (?) ORDER BY id', [rows.map(r => r.id)]);
    return rows.map(row => toOrder(row, items.filter(i => i.orderId === row.id)));
}

/** Kiểm tra thông tin khách gửi lên; trả về thông tin đã chuẩn hóa */
function readCustomer(info = {}) {
    const name = String(info.name || '').trim();
    const phone = normalizePhone(info.phone);
    const email = String(info.email || '').trim();
    const address = String(info.address || '').trim();
    const note = String(info.note || '').trim();
    if (!name || name.length > 80) throw httpError(400, 'Vui lòng nhập họ và tên (tối đa 80 ký tự).');
    if (!/^0\d{9,10}$/.test(phone)) throw httpError(400, 'Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.');
    if (email && (!EMAIL_RE.test(email) || email.length > 100)) throw httpError(400, 'Email không hợp lệ.');
    if (address.length < 5 || address.length > 300) throw httpError(400, 'Vui lòng nhập địa chỉ giao hàng đầy đủ.');
    if (note.length > 300) throw httpError(400, 'Ghi chú tối đa 300 ký tự.');
    const detail = info.addressDetail && typeof info.addressDetail === 'object' ? info.addressDetail : null;
    return { customerName: name, customerPhone: phone, customerEmail: email || null, address, addressDetail: detail, note: note || null };
}

export function orderRoutes({ db }) {
    const router = Router();
    const getOrder = async id => (await loadOrders(db, 'WHERE id = ?', [id]))[0] || null;

    router.post('/', async (req, res) => {
        const customer = readCustomer(req.body.customerInfo);
        const wanted = Array.isArray(req.body.items) ? req.body.items : [];
        if (!wanted.length || wanted.length > 50) throw httpError(400, 'Giỏ hàng trống hoặc quá nhiều sản phẩm.');
        if (wanted.some(i => !Number.isInteger(Number(i.quantity)) || i.quantity < 1 || i.quantity > 999)) throw httpError(400, 'Số lượng sản phẩm không hợp lệ.');
        const paymentMethod = req.body.paymentMethod === 'bank' ? 'bank' : 'cod';
        // Mã đơn do trình duyệt tạo trước (đã in trên mã QR chuyển khoản); không hợp lệ thì server tự tạo
        const code = /^[A-Z][A-Z0-9]{7}$/.test(req.body.code) ? req.body.code : `D${newId().replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 7).padEnd(7, 'X')}`;

        const conn = await db.getConnection();
        try {
            await conn.beginTransaction();
            // Khóa các dòng sản phẩm trong lúc tạo đơn để đọc đúng giá / tồn kho
            const [products] = await conn.query('SELECT id, name, price, stock FROM products WHERE id IN (?) FOR UPDATE', [wanted.map(i => i.id)]);
            const items = wanted.map(i => {
                const product = products.find(p => String(p.id) === String(i.id));
                if (!product) throw httpError(409, `Sản phẩm "${i.name || i.id}" đã ngừng bán, vui lòng cập nhật lại giỏ hàng.`);
                if (product.stock < i.quantity) throw httpError(409, `Sản phẩm "${product.name}" chỉ còn ${product.stock} trong kho. Vui lòng cập nhật lại giỏ hàng!`);
                return { productId: product.id, name: product.name, price: product.price, quantity: Number(i.quantity) };
            });

            // Tính lại tiền theo giá trong CSDL, không tin số tiền trình duyệt gửi lên
            const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
            let coupon = null;
            if (req.body.couponCode) {
                const [rows] = await conn.query('SELECT * FROM coupons WHERE code = ?', [String(req.body.couponCode).toUpperCase()]);
                coupon = rows[0] ? fromRow('coupons', rows[0]) : null;
                const error = couponError(coupon, subtotal);
                if (error) throw httpError(409, error);
            }
            const totals = calcTotals(subtotal, coupon, { ...DEFAULT_SETTINGS, ...(await readSettings(conn)) });
            if (req.body.totalAmount !== undefined && Number(req.body.totalAmount) !== totals.total) {
                throw httpError(409, 'Giá sản phẩm vừa thay đổi, vui lòng kiểm tra lại tổng tiền trước khi đặt.');
            }

            const id = await insert(conn, 'orders', {
                ...customer, code, userId: req.user?.id ?? null,
                subtotal: totals.subtotal, discount: totals.discount, couponCode: coupon?.code ?? null,
                shippingFee: totals.shippingFee, totalAmount: totals.total,
                paymentMethod, paymentStatus: 'Chưa thanh toán', status: ORDER_STATUS.PENDING,
                stockApplied: false, // Quản lý duyệt đơn mới trừ kho
                emailSent: false, timestamp: new Date(),
            }, newId());
            await conn.query('INSERT INTO order_items (orderId, productId, name, price, quantity) VALUES ?',
                [items.map(i => [id, i.productId, i.name, i.price, i.quantity])]);
            await conn.commit();
            res.status(201).json(await getOrder(id));
        } catch (error) {
            await conn.rollback();
            if (error.code === 'ER_DUP_ENTRY') throw httpError(409, 'Mã đơn bị trùng, vui lòng tải lại trang thanh toán.');
            throw error;
        } finally {
            conn.release();
        }
    });

    router.get('/', requireUser, async (req, res) => {
        res.json(req.user.role === ROLES.MANAGER
            ? await loadOrders(db)
            : await loadOrders(db, 'WHERE userId = ?', [req.user.id]));
    });

    // Chỉ trả đơn khi số điện thoại khớp, để người khác không xem được đơn của bạn
    router.get('/lookup', async (req, res) => {
        const code = String(req.query.code || '').trim().replace(/^#/, '');
        const [order] = await loadOrders(db, 'WHERE code = ? OR id = ?', [code.toUpperCase(), code]);
        if (!order || normalizePhone(order.customerInfo.phone) !== normalizePhone(req.query.phone)) {
            throw httpError(404, 'Không tìm thấy đơn hàng khớp mã đơn và số điện thoại.');
        }
        res.json(order);
    });

    router.get('/:id', async (req, res) => {
        const order = await getOrder(req.params.id);
        if (!order) throw httpError(404, 'Không tìm thấy đơn hàng.');
        res.json(order);
    });

    router.patch('/:id', async (req, res) => {
        const keys = Object.keys(req.body);
        const isManager = req.user?.role === ROLES.MANAGER;
        // Khách (kể cả chưa đăng nhập) chỉ được báo "đã gửi email xác nhận" cho đơn vừa đặt
        const emailOnly = keys.length === 1 && req.body.emailSent === true;
        if (!isManager && !emailOnly) {
            throw httpError(req.user ? 403 : 401, req.authError || 'Chỉ Quản lý mới được cập nhật đơn hàng.');
        }
        if (keys.some(key => !MANAGER_FIELDS.includes(key))) throw httpError(400, 'Có trường không được phép sửa.');
        if ('status' in req.body && !Object.values(ORDER_STATUS).includes(req.body.status)) throw httpError(400, 'Trạng thái đơn không hợp lệ.');
        if (!(await update(db, 'orders', req.params.id, req.body))) throw httpError(404, 'Không tìm thấy đơn hàng.');
        res.json(await getOrder(req.params.id));
    });
    return router;
}
