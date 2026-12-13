/**
 * Ứng dụng Express: RESTful API (/api/...) + phục vụ giao diện web trong thư mục src
 */
import express from 'express';
import { fileURLToPath } from 'node:url';
import { createTokenService, readUser, verifyGoogleCredential } from './auth.js';
import { authRoutes, userRoutes } from './routes/auth.js';
import { productRoutes, reviewRoutes, wishlistRoutes } from './routes/products.js';
import { couponRoutes, settingsRoutes } from './routes/shop.js';
import { orderRoutes } from './routes/orders.js';

const WEB_DIR = fileURLToPath(new URL('../src', import.meta.url));
// Mã lỗi khi MySQL chưa bật / mất kết nối / CSDL chưa tạo xong
const DB_DOWN_CODES = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'PROTOCOL_CONNECTION_LOST', 'ER_BAD_DB_ERROR', 'ER_NO_SUCH_TABLE'];

/**
 * @param {Object} options
 * @param {import('mysql2/promise').Pool} options.db - pool kết nối MySQL
 * @param {string} options.jwtSecret - khóa ký token
 * @param {string} [options.googleClientId] - OAuth Client ID cho đăng nhập Google
 * @param {Function} [options.verifyGoogle] - thay hàm xác minh Google (dùng khi kiểm thử)
 */
export function createApp({ db, jwtSecret, googleClientId = '', verifyGoogle }) {
    const tokens = createTokenService(jwtSecret);
    const ctx = { db, tokens, verifyGoogle: verifyGoogle || (credential => verifyGoogleCredential(credential, googleClientId)) };

    const api = express.Router();
    api.use(express.json({ limit: '200kb' }));
    api.use(readUser(db, tokens));
    api.get('/config', (req, res) => res.json({ googleClientId })); // cấu hình công khai cho trình duyệt
    api.use('/auth', authRoutes(ctx));
    api.use('/users', userRoutes(ctx));
    api.use('/products', productRoutes(ctx));
    api.use('/reviews', reviewRoutes(ctx));
    api.use('/wishlist', wishlistRoutes(ctx));
    api.use('/coupons', couponRoutes(ctx));
    api.use('/settings', settingsRoutes(ctx));
    api.use('/orders', orderRoutes(ctx));
    api.use((req, res) => res.status(404).json({ error: 'Không tìm thấy API.' }));

    const app = express();
    app.disable('x-powered-by');
    app.use('/api', api);
    app.use(express.static(WEB_DIR));

    // Lỗi có mã (httpError) trả đúng thông báo; lỗi khác ghi log, trả thông báo chung (không lộ chi tiết CSDL)
    app.use((error, req, res, next) => {
        if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Dữ liệu gửi lên không phải JSON hợp lệ.' });
        if (DB_DOWN_CODES.includes(error.code)) {
            return res.status(503).json({ error: 'Chưa kết nối được CSDL MySQL. Mở XAMPP Control Panel, bấm Start ở dòng MySQL rồi tải lại trang.' });
        }
        if (error.status && error.status < 500 || error.status === 502 || error.status === 503) {
            return res.status(error.status).json({ error: error.message });
        }
        console.error(error);
        res.status(500).json({ error: 'Lỗi máy chủ, vui lòng thử lại.' });
    });
    return app;
}
