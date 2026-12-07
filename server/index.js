/**
 * Khởi động server: npm start  →  http://localhost:3000
 * Cấu hình trong file .env (sao chép từ .env.example); thiếu file thì dùng mặc định của XAMPP (root, không mật khẩu).
 */
import crypto from 'node:crypto';
import { createPool, DB_CONFIG } from './db.js'; // db.js nạp .env trước
import { createApp } from './app.js';

const PORT = Number(process.env.PORT) || 3000;
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
    jwtSecret = crypto.randomBytes(32).toString('hex');
    console.warn('⚠ Chưa đặt JWT_SECRET trong .env: dùng khóa tạm, khởi động lại server thì mọi người phải đăng nhập lại.');
}

const db = createPool();
try {
    const [tables] = await db.query("SHOW TABLES LIKE 'products'");
    if (!tables.length) {
        console.error(`CSDL "${DB_CONFIG.database}" chưa có bảng. Chạy: npm run db:init`);
        process.exit(1);
    }
} catch (error) {
    console.error(error.code === 'ER_BAD_DB_ERROR'
        ? `Chưa có CSDL "${DB_CONFIG.database}". Chạy: npm run db:init`
        : `Không kết nối được MySQL tại ${DB_CONFIG.host}:${DB_CONFIG.port} (${error.code || error.message}).\n`
          + 'Mở XAMPP Control Panel và bấm Start ở dòng MySQL, rồi chạy lại npm start.');
    process.exit(1);
}

createApp({ db, jwtSecret, googleClientId: process.env.GOOGLE_CLIENT_ID || '' })
    .listen(PORT, () => console.log(`Cosmetics Store đang chạy: http://localhost:${PORT}  (CSDL MySQL: ${DB_CONFIG.database})`))
    .on('error', error => {
        console.error(error.code === 'EADDRINUSE' ? `Cổng ${PORT} đang bị chương trình khác dùng, tắt nó rồi chạy lại.` : error);
        process.exit(1);
    });
