/**
 * Auth Module - Đăng nhập / đăng ký cho khách hàng và quản lý
 * Mật khẩu băm PBKDF2-SHA256 với muối (salt) riêng từng tài khoản; phiên đăng nhập lưu trong trình duyệt.
 *
 * Lưu ý: xác thực chạy ở trình duyệt vì json-server không có đăng nhập — API /users vẫn đọc được
 * (lộ email, SĐT, mã băm). Đủ cho đồ án; cửa hàng thật cần backend tự kiểm mật khẩu và cấp token.
 */

const SESSION_KEY = 'auth_session';
const PBKDF2_ITERATIONS = 100000;

export const ROLES = { CUSTOMER: 'customer', MANAGER: 'manager' };
export const ROLE_NAMES = { customer: 'Khách hàng', manager: 'Quản lý' };

const toHex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');

export const randomSalt = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

/** Băm mật khẩu bằng PBKDF2-SHA256 (chậm có chủ đích để khó dò mật khẩu) */
export async function hashPassword(password, salt) {
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITERATIONS },
        key, 256);
    return toHex(bits);
}

export async function verifyPassword(password, user) {
    return Boolean(user && user.salt && user.passwordHash) && (await hashPassword(password, user.salt)) === user.passwordHash;
}

/** @returns {string} Lỗi tiếng Việt, rỗng nếu mật khẩu đạt yêu cầu */
export function passwordError(password) {
    if (password.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
    if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Mật khẩu cần có cả chữ và số.';
    return '';
}

const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];

/**
 * Đọc ID token (JWT) Google trả về khi khách bấm "Đăng nhập với Google"
 * Lưu ý: trình duyệt chỉ kiểm tra nội dung token (đúng Client ID, đúng Google cấp, còn hạn, email đã xác minh),
 * không kiểm chữ ký — cùng giới hạn với phần đăng nhập chạy ở trình duyệt; backend thật phải xác minh chữ ký.
 * @returns {{googleId: string, email: string, name: string}}
 */
export function parseGoogleCredential(credential, clientId, nowSeconds = Date.now() / 1000) {
    let payload;
    try {
        const part = String(credential).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
        const bytes = Uint8Array.from(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')), c => c.charCodeAt(0));
        payload = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
        throw new Error('Phản hồi đăng nhập Google không hợp lệ.');
    }
    if (payload.aud !== clientId || !GOOGLE_ISSUERS.includes(payload.iss)) throw new Error('Phản hồi đăng nhập Google không dành cho trang này.');
    if (!(payload.exp > nowSeconds)) throw new Error('Phiên đăng nhập Google đã hết hạn, vui lòng thử lại.');
    if (!payload.sub || !payload.email || payload.email_verified !== true) throw new Error('Email Google chưa được xác minh.');
    const email = String(payload.email).toLowerCase();
    return { googleId: String(payload.sub), email, name: String(payload.name || email.split('@')[0]).slice(0, 80) };
}

// ===== Phiên đăng nhập =====

/** Thông tin công khai của người đang đăng nhập (không chứa mã băm) hoặc null */
export function currentUser() {
    try {
        return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
        return null;
    }
}

export function setSession(user) {
    const { id, name, email, phone, username, role } = user;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ id, name, email, phone, username, role })); } catch { /* ẩn danh */ }
}

export function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch { /* bỏ qua */ }
}

export const isManager = () => currentUser()?.role === ROLES.MANAGER;
