/**
 * Wishlist Module - Sản phẩm yêu thích.
 * Khách chưa đăng nhập: lưu id trong localStorage của trình duyệt.
 * Đã đăng nhập: lưu thêm vào bảng wishlists (MySQL) để mở ở máy khác vẫn thấy.
 */

import { getSavedWishlist, saveWish } from './api.js';
import { currentUser, isManager } from './auth.js';

const WISHLIST_KEY = 'wishlist';
const isCustomer = () => Boolean(currentUser()) && !isManager();

export function getWishlist() {
    try {
        const ids = JSON.parse(localStorage.getItem(WISHLIST_KEY) || '[]');
        return Array.isArray(ids) ? ids.map(String) : [];
    } catch {
        return [];
    }
}

export const isWished = id => getWishlist().includes(String(id));

function save(ids) {
    try { localStorage.setItem(WISHLIST_KEY, JSON.stringify(ids)); } catch { /* chế độ ẩn danh: chỉ giữ trong phiên */ }
    updateWishCount();
}

/**
 * Thêm/bỏ sản phẩm khỏi danh sách yêu thích
 * @returns {boolean} true nếu sau thao tác sản phẩm đang được yêu thích
 */
export function toggleWish(id) {
    const ids = getWishlist();
    const key = String(id);
    const next = ids.includes(key) ? ids.filter(x => x !== key) : [...ids, key];
    save(next);
    // shortcut: lỗi mạng thì thao tác chỉ còn trong máy (thêm sẽ được gộp lại lần đồng bộ sau, bỏ thì không); cần chắc hơn thì chờ server rồi mới đổi trái tim
    if (isCustomer()) saveWish(key, next.includes(key)).catch(error => console.error(error));
    return next.includes(key);
}

/** Sau khi đăng nhập / mở trang: đưa các sản phẩm đã thích trong máy lên CSDL rồi dùng danh sách của tài khoản */
export async function syncWishlist() {
    if (!isCustomer()) return;
    const saved = await getSavedWishlist();
    const missing = getWishlist().filter(id => !saved.includes(id));
    // Sản phẩm đã bị xóa thì server báo 404 → bỏ khỏi danh sách
    const added = await Promise.all(missing.map(id => saveWish(id, true).then(() => id, () => null)));
    save([...saved, ...added.filter(Boolean)]);
}

/** Đăng xuất: xóa danh sách trong máy để người dùng sau trên cùng máy không thấy */
export const clearWishlist = () => save([]);

export function updateWishCount() {
    const el = document.getElementById('wishCount');
    if (!el) return;
    const count = getWishlist().length;
    el.textContent = count;
    el.classList.toggle('is-empty', count === 0);
}
