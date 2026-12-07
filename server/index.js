/**
 * Khởi động server: npm start (hoặc bấm đúp "Cosmetics Store" trên Desktop)  →  http://localhost:3000
 * Cấu hình trong file .env (sao chép từ .env.example); thiếu file thì dùng mặc định của XAMPP (root, không mật khẩu).
 * MySQL chưa bật thì server vẫn chạy và tự thử kết nối lại; lần đầu tự tạo CSDL, bảng và dữ liệu mẫu.
 */
import crypto from 'node:crypto';
import { createPool, DB_CONFIG } from './db.js'; // db.js nạp .env trước
import { createApp } from './app.js';
import { initDatabase } from './init-db.js';

const PORT = Number(process.env.PORT) || 3000;
const RETRY_MS = 5000;
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
    jwtSecret = crypto.randomBytes(32).toString('hex');
    console.warn('⚠ Chưa đặt JWT_SECRET trong .env: dùng khóa tạm, khởi động lại server thì mọi người phải đăng nhập lại.');
}

/** Tạo CSDL / bảng / dữ liệu mẫu nếu chưa có (giữ nguyên dữ liệu đang có); MySQL chưa bật thì thử lại sau 5 giây */
async function prepareDatabase() {
    try {
        const { seeded } = await initDatabase();
        console.log(seeded
            ? `Đã tạo CSDL "${DB_CONFIG.database}" và nạp dữ liệu mẫu.`
            : `Đã kết nối MySQL (CSDL "${DB_CONFIG.database}").`);
    } catch (error) {
        console.warn(`Chưa kết nối được MySQL tại ${DB_CONFIG.host}:${DB_CONFIG.port} (${error.code || error.message}). `
            + 'Mở XAMPP Control Panel và bấm Start ở dòng MySQL; server tự thử lại sau 5 giây...');
        setTimeout(prepareDatabase, RETRY_MS);
    }
}

createApp({ db: createPool(), jwtSecret, googleClientId: process.env.GOOGLE_CLIENT_ID || '' })
    .listen(PORT, () => {
        console.log(`Cosmetics Store đang chạy: http://localhost:${PORT}`);
        prepareDatabase();
    })
    .on('error', error => {
        console.error(error.code === 'EADDRINUSE' ? `Cổng ${PORT} đang bị chương trình khác dùng, tắt nó rồi chạy lại.` : error);
        process.exit(1);
    });
