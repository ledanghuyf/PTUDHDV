/**
 * Auth Module - Phiên đăng nhập phía trình duyệt cho khách hàng và quản lý
 * Server (server/auth.js) kiểm tra mật khẩu, cấp token JWT và phân quyền; trình duyệt chỉ lưu
 * thông tin hiển thị + token để gửi kèm mỗi lần gọi API.
 */

const SESSION_KEY = 'auth_session';

export const ROLES = { CUSTOMER: 'customer', MANAGER: 'manager' };
export const ROLE_NAMES = { customer: 'Khách hàng', manager: 'Quản lý' };

/** Quy tắc mật khẩu (dùng chung cho trình duyệt và server) @returns {string} lỗi tiếng Việt, rỗng nếu đạt */
export function passwordError(password) {
    if (password.length < 8) return 'Mật khẩu cần ít nhất 8 ký tự.';
    if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'Mật khẩu cần có cả chữ và số.';
    return '';
}

// ===== Phiên đăng nhập =====

/** Người đang đăng nhập { id, name, email, phone, username, role, token } hoặc null */
export function currentUser() {
    try {
        const session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
        return session?.token ? session : null; // phiên kiểu cũ (chưa có token) coi như chưa đăng nhập
    } catch {
        return null;
    }
}

/** Lưu phiên; không truyền token thì giữ token hiện tại (VD: cập nhật lại tên, quyền) */
export function setSession(user, token = currentUser()?.token) {
    const { id, name, email, phone, username, role } = user;
    try { localStorage.setItem(SESSION_KEY, JSON.stringify({ id, name, email, phone, username, role, token })); } catch { /* ẩn danh */ }
}

export function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch { /* bỏ qua */ }
}

export const isManager = () => currentUser()?.role === ROLES.MANAGER;
