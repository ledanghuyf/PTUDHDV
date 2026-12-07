/**
 * DB Module - Kết nối MySQL (XAMPP) và chuyển đổi dòng dữ liệu <-> đối tượng JSON của API
 */
import mysql from 'mysql2/promise';

// Đọc cấu hình từ .env (nếu có) trước khi lấy DB_CONFIG; không có file thì dùng mặc định của XAMPP
try { process.loadEnvFile(); } catch { /* chưa có .env */ }

export const DB_CONFIG = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'mypham',
};

/** Tạo pool kết nối; timezone 'Z' để thời gian lưu và đọc theo UTC (khớp chuỗi ISO của trình duyệt) */
export const createPool = (database = DB_CONFIG.database) =>
    mysql.createPool({ ...DB_CONFIG, database, timezone: 'Z', charset: 'utf8mb4', connectionLimit: 10 });

/**
 * Kiểu từng cột được phép ghi qua API: str | int | bool | date | json.
 * Cột không có trong danh sách sẽ bị bỏ qua (chặn ghi cột lạ, chặn SQL injection qua tên cột).
 */
export const COLUMNS = {
    products: {
        name: 'str', brand: 'str', category: 'str', price: 'int', originalPrice: 'int', stock: 'int', soldCount: 'int',
        featured: 'bool', image: 'str', description_short: 'str', description_long: 'str',
        sourceName: 'str', sourceUrl: 'str', imageSource: 'str',
    },
    users: {
        username: 'str', name: 'str', email: 'str', phone: 'str', role: 'str',
        salt: 'str', passwordHash: 'str', googleId: 'str', createdAt: 'date',
    },
    reviews: { productId: 'int', userId: 'str', author: 'str', rating: 'int', comment: 'str', timestamp: 'date' },
    coupons: {
        code: 'str', type: 'str', value: 'int', maxDiscount: 'int', minOrder: 'int',
        expiresAt: 'date', active: 'bool', description: 'str',
    },
    orders: {
        code: 'str', userId: 'str', customerName: 'str', customerPhone: 'str', customerEmail: 'str',
        address: 'str', addressDetail: 'json', note: 'str', subtotal: 'int', discount: 'int', couponCode: 'str',
        shippingFee: 'int', totalAmount: 'int', paymentMethod: 'str', paymentStatus: 'str', status: 'str',
        stockApplied: 'bool', emailSent: 'bool', timestamp: 'date', approvedAt: 'date', cancelledAt: 'date', deliveredAt: 'date',
    },
};

/** Đối tượng API → giá trị cột (chỉ giữ cột hợp lệ của bảng) */
export function toRow(table, data) {
    const row = {};
    for (const [key, type] of Object.entries(COLUMNS[table])) {
        if (!(key in data)) continue;
        const value = data[key];
        if (value === null || value === undefined || value === '') { row[key] = null; continue; }
        row[key] = type === 'int' ? Math.round(Number(value))
            : type === 'bool' ? (value ? 1 : 0)
            : type === 'date' ? new Date(value)
            : type === 'json' ? JSON.stringify(value)
            : String(value).trim();
    }
    return row;
}

/** Dòng MySQL → đối tượng API (id dạng chuỗi, 0/1 → true/false, ngày → chuỗi ISO, JSON → đối tượng) */
export function fromRow(table, row) {
    const obj = { ...row, id: String(row.id) };
    for (const [key, type] of Object.entries(COLUMNS[table])) {
        const value = obj[key];
        if (value === null || value === undefined) continue;
        if (type === 'bool') obj[key] = Boolean(value);
        else if (type === 'date') obj[key] = new Date(value).toISOString();
        else if (type === 'json' && typeof value === 'string') obj[key] = JSON.parse(value); // MariaDB lưu JSON dạng chữ
    }
    if (table === 'reviews' && obj.productId !== null) obj.productId = String(obj.productId);
    return obj;
}

/** INSERT ... SET ? với các cột hợp lệ; trả về id (insertId nếu bảng tự tăng) */
export async function insert(db, table, data, id) {
    const row = toRow(table, data);
    if (id !== undefined) row.id = id;
    const [result] = await db.query(`INSERT INTO ${table} SET ?`, [row]);
    return String(id ?? result.insertId);
}

/** UPDATE ... SET ? WHERE id = ?; trả về số dòng bị ảnh hưởng */
export async function update(db, table, id, data) {
    const row = toRow(table, data);
    if (!Object.keys(row).length) return 0;
    const [result] = await db.query(`UPDATE ${table} SET ? WHERE id = ?`, [row, id]);
    return result.affectedRows;
}
