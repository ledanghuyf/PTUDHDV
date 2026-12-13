/**
 * Tạo CSDL + bảng và nạp dữ liệu mẫu.
 *   npm run db:init                      → tạo CSDL/bảng nếu chưa có, nạp database/seed.json nếu chưa có sản phẩm
 *   npm run db:init -- --reset           → XÓA SẠCH các bảng rồi tạo lại + nạp dữ liệu mẫu
 *   npm run db:init -- --from file.json  → nạp từ file JSON khác (cùng cấu trúc db.json cũ của json-server)
 */
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { DB_CONFIG, insert } from './db.js';

const SCHEMA_FILE = fileURLToPath(new URL('../database/schema.sql', import.meta.url));
export const SEED_FILE = fileURLToPath(new URL('../database/seed.json', import.meta.url));
// Thứ tự xóa: bảng con trước bảng cha (khóa ngoại)
const TABLES = ['wishlists', 'order_items', 'orders', 'reviews', 'coupons', 'settings', 'products', 'users'];

/**
 * @param {{database?: string, reset?: boolean, seedFile?: string}} options
 * @returns {Promise<{seeded: boolean, counts: Object}>}
 */
export async function initDatabase({ database = DB_CONFIG.database, reset = false, seedFile = SEED_FILE } = {}) {
    if (!/^\w+$/.test(database)) throw new Error(`Tên CSDL không hợp lệ: ${database}`);
    const conn = await mysql.createConnection({ ...DB_CONFIG, database: undefined, multipleStatements: true, timezone: 'Z', charset: 'utf8mb4' });
    try {
        await conn.query(`CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
        await conn.query(`USE \`${database}\``);
        if (reset) await conn.query(`DROP TABLE IF EXISTS ${TABLES.join(', ')}`);
        await conn.query(fs.readFileSync(SCHEMA_FILE, 'utf8'));

        const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM products');
        if (n > 0) return { seeded: false, counts: await countRows(conn) };

        await conn.beginTransaction();
        await seed(conn, JSON.parse(fs.readFileSync(seedFile, 'utf8')));
        await conn.commit();
        return { seeded: true, counts: await countRows(conn) };
    } finally {
        await conn.end();
    }
}

/** Nạp dữ liệu dạng db.json (json-server) vào các bảng */
export async function seed(db, data) {
    for (const user of data.users || []) await insert(db, 'users', user, user.id);
    for (const product of data.products || []) await insert(db, 'products', product, Number(product.id));
    const productIds = new Set((data.products || []).map(p => String(p.id)));
    const userIds = new Set((data.users || []).map(u => String(u.id)));

    for (const review of data.reviews || []) {
        if (productIds.has(String(review.productId))) await insert(db, 'reviews', { ...review, userId: null });
    }
    for (const coupon of data.coupons || []) await insert(db, 'coupons', coupon, coupon.id);
    for (const [name, value] of Object.entries(data.settings || {})) {
        await db.query('INSERT INTO settings (name, value) VALUES (?, ?)', [name, JSON.stringify(value)]);
    }
    for (const order of data.orders || []) {
        const info = order.customerInfo || {};
        await insert(db, 'orders', {
            ...order,
            userId: userIds.has(String(order.userId)) ? order.userId : null,
            customerName: info.name, customerPhone: info.phone, customerEmail: info.email,
            address: info.address, addressDetail: info.addressDetail, note: info.note,
        }, order.id);
        for (const item of order.items || []) {
            await db.query('INSERT INTO order_items (orderId, productId, name, price, quantity) VALUES (?, ?, ?, ?, ?)',
                [order.id, productIds.has(String(item.id)) ? Number(item.id) : null, item.name, item.price, item.quantity]);
        }
    }
}

async function countRows(conn) {
    const counts = {};
    for (const table of TABLES) [[{ n: counts[table] }]] = await conn.query(`SELECT COUNT(*) AS n FROM ${table}`);
    return counts;
}

// Chạy trực tiếp: node server/init-db.js [--reset] [--from file.json]
if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) {
    const args = process.argv.slice(2);
    const fromIndex = args.indexOf('--from');
    try {
        const result = await initDatabase({
            reset: args.includes('--reset'),
            seedFile: fromIndex !== -1 ? args[fromIndex + 1] : SEED_FILE,
        });
        console.log(result.seeded
            ? `Đã tạo CSDL "${DB_CONFIG.database}" và nạp dữ liệu:`
            : `CSDL "${DB_CONFIG.database}" đã có dữ liệu, giữ nguyên (muốn làm lại từ đầu: npm run db:init -- --reset):`);
        console.table(result.counts);
    } catch (error) {
        console.error(error.code === 'ECONNREFUSED'
            ? 'Không kết nối được MySQL. Mở XAMPP Control Panel và bấm Start ở dòng MySQL rồi chạy lại.'
            : error);
        process.exitCode = 1;
    }
}
