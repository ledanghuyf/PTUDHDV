/**
 * API Module - Gọi RESTful API của server (Node.js/Express + MySQL),
 * API đơn vị hành chính và Google Apps Script (email, chatbot)
 */

import { SHOP } from './config.js';
import { currentUser, clearSession } from './auth.js';

// Server phục vụ cả giao diện lẫn API nên dùng đường dẫn tương đối, chạy ở cổng nào cũng được
const BASE_URL = '/api';

/**
 * Gọi API (tự gửi kèm token nếu đã đăng nhập) và trả về JSON.
 * Lỗi từ server (VD: "Sản phẩm chỉ còn 2 trong kho") được giữ nguyên để hiện cho người dùng.
 * @param {string} path - Đường dẫn API (VD: '/products')
 * @param {string} errorMessage - Thông báo khi server không ghi rõ lỗi
 * @param {Object} [options] - Tùy chọn fetch (method, body...)
 */
async function request(path, errorMessage, options = {}) {
    const token = currentUser()?.token;
    const headers = {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
    let response;
    try {
        response = await fetch(`${BASE_URL}${path}`, { ...options, headers });
    } catch (error) {
        console.error(errorMessage, error);
        throw new Error('Không kết nối được máy chủ. Vui lòng kiểm tra server (npm start) rồi thử lại.');
    }
    const data = await response.json().catch(() => null);
    if (!response.ok) {
        if (response.status === 401 && token) clearSession(); // token hết hạn / tài khoản bị xóa → đăng nhập lại
        throw Object.assign(new Error(data?.error || errorMessage), { status: response.status });
    }
    return data;
}

const sendJson = (method, data) => ({ method, body: JSON.stringify(data) });

/** Như request nhưng trả về null khi không tìm thấy (404) */
const findOrNull = (path, errorMessage) =>
    request(path, errorMessage).catch(error => { if (error.status === 404) return null; throw error; });

// Cấu hình công khai từ server (Client ID đăng nhập Google)
export const getPublicConfig = () => request('/config', 'Không thể tải cấu hình.');

// ===== Sản phẩm =====
export const getAllProducts = () =>
    request('/products', 'Không thể tải danh sách sản phẩm. Vui lòng kiểm tra kết nối máy chủ.');

export const getProductById = (id) =>
    request(`/products/${id}`, 'Không thể tải thông tin sản phẩm. Vui lòng thử lại.');

/**
 * Cập nhật một phần thông tin sản phẩm (VD: { stock, soldCount } sau khi đặt hàng)
 */
export const updateProduct = (id, data) =>
    request(`/products/${id}`, `Không thể cập nhật sản phẩm ID ${id}.`, sendJson('PATCH', data));

export const createProduct = (data) =>
    request('/products', 'Không thể thêm sản phẩm.', sendJson('POST', data));

export const deleteProduct = (id) =>
    request(`/products/${id}`, 'Không thể xóa sản phẩm.', { method: 'DELETE' });

// ===== Tài khoản (khách hàng / quản lý) =====
/** Đăng nhập bằng email, số điện thoại hoặc tên tài khoản @returns {Promise<{token, user}>} */
export const login = (identifier, password) =>
    request('/auth/login', 'Không thể đăng nhập. Vui lòng thử lại.', sendJson('POST', { identifier, password }));

/** @param {{name, email, phone, password}} data @returns {Promise<{token, user}>} */
export const register = (data) =>
    request('/auth/register', 'Không thể tạo tài khoản. Vui lòng thử lại.', sendJson('POST', data));

/** Gửi ID token Google để server xác minh @returns {Promise<{token, user}>} */
export const loginWithGoogle = (credential) =>
    request('/auth/google', 'Không thể đăng nhập bằng Google. Vui lòng thử lại.', sendJson('POST', { credential }));

/** Tài khoản đang đăng nhập (bản mới nhất trong CSDL) */
export const getMe = () =>
    request('/auth/me', 'Không thể tải thông tin tài khoản.');

/** Tự sửa thông tin / đổi mật khẩu @param {{name?, email?, phone?, currentPassword?, newPassword?}} data */
export const updateMe = (data) =>
    request('/auth/me', 'Không thể lưu thông tin tài khoản.', sendJson('PATCH', data));

// Sản phẩm yêu thích của tài khoản đang đăng nhập (mảng id)
export const getSavedWishlist = () =>
    request('/wishlist', 'Không thể tải danh sách yêu thích.');

export const saveWish = (id, wished) =>
    request(`/wishlist/${encodeURIComponent(id)}`, 'Không thể lưu sản phẩm yêu thích.', { method: wished ? 'PUT' : 'DELETE' });

// Quản lý: danh sách tài khoản, cấp/gỡ quyền
export const getUsers = () =>
    request('/users', 'Không thể tải danh sách tài khoản.');

export const updateUser = (id, data) =>
    request(`/users/${id}`, 'Không thể cập nhật tài khoản.', sendJson('PATCH', data));

/** Đơn hàng của tài khoản đang đăng nhập (Quản lý nhận tất cả đơn) */
export const getMyOrders = () =>
    request('/orders', 'Không thể tải đơn hàng của bạn.');

// ===== Cấu hình nội dung trang (thanh thông báo, banner, phí ship...) =====
export const getSettings = () =>
    request('/settings', 'Không thể tải cấu hình cửa hàng.');

export const updateSettings = (data) =>
    request('/settings', 'Không thể lưu cấu hình cửa hàng.', sendJson('PATCH', data));

// ===== Mã giảm giá =====
export const getCoupons = () =>
    request('/coupons', 'Không thể tải mã giảm giá.');

/** @returns {Promise<Object|null>} Mã giảm giá theo code (không phân biệt hoa thường) hoặc null */
export const findCoupon = (code) =>
    findOrNull(`/coupons/check?code=${encodeURIComponent(code.trim())}`, 'Không thể kiểm tra mã giảm giá.');

export const createCoupon = (data) =>
    request('/coupons', 'Không thể thêm mã giảm giá.', sendJson('POST', data));

export const updateCoupon = (id, data) =>
    request(`/coupons/${id}`, 'Không thể cập nhật mã giảm giá.', sendJson('PATCH', data));

export const deleteCoupon = (id) =>
    request(`/coupons/${id}`, 'Không thể xóa mã giảm giá.', { method: 'DELETE' });

// ===== Đánh giá =====
export const getAllReviews = () =>
    request('/reviews', 'Không thể tải đánh giá. Vui lòng thử lại.');

export const getReviewsByProductId = (productId) =>
    request(`/reviews?productId=${encodeURIComponent(productId)}`, 'Không thể tải đánh giá. Vui lòng thử lại.');

/**
 * @param {Object} reviewData - { productId, author, rating (1-5), comment }
 */
export const postReview = (reviewData) =>
    request('/reviews', 'Không thể gửi đánh giá. Vui lòng thử lại.', sendJson('POST', reviewData));

// ===== Đơn hàng =====
/**
 * Server tự tính lại tiền theo giá trong CSDL, kiểm tồn kho và mã giảm giá
 * @param {Object} orderData - { code, customerInfo, items: [{id, quantity}], couponCode, paymentMethod, totalAmount }
 * @returns {Promise<Object>} Đơn hàng vừa tạo (có id)
 */
export const createOrder = (orderData) =>
    request('/orders', 'Không thể tạo đơn hàng. Vui lòng thử lại.', sendJson('POST', orderData));

export const getOrderById = (id) =>
    request(`/orders/${id}`, 'Không tìm thấy đơn hàng.');

export const getOrders = () =>
    request('/orders', 'Không thể tải danh sách đơn hàng.');

/**
 * Tra cứu đơn bằng mã đơn + số điện thoại (server chỉ trả đơn khi số điện thoại khớp)
 * @returns {Promise<Object|null>}
 */
export const findOrderByCode = (code, phone) =>
    findOrNull(`/orders/lookup?code=${encodeURIComponent(code)}&phone=${encodeURIComponent(phone)}`, 'Không thể tra cứu đơn hàng.');

// ===== Đơn vị hành chính Việt Nam (sau sáp nhập 01/07/2025: Tỉnh/Thành phố → Phường/Xã) =====
// API miễn phí, cho phép gọi từ trình duyệt: https://provinces.open-api.vn
const ADDRESS_API = 'https://provinces.open-api.vn/api/v2';

async function getAddressData(path) {
    const response = await fetch(`${ADDRESS_API}${path}`);
    if (!response.ok) throw new Error('Không tải được danh sách địa chỉ. Vui lòng thử lại.');
    return response.json();
}

/** @returns {Promise<Array<{code:number, name:string}>>} 34 tỉnh/thành phố */
export const getProvinces = () => getAddressData('/p/');

/** @returns {Promise<Array<{code:number, name:string}>>} Phường/xã thuộc tỉnh */
export const getWards = async (provinceCode) => (await getAddressData(`/p/${provinceCode}?depth=2`)).wards;

export const updateOrder = (id, data) =>
    request(`/orders/${id}`, 'Không thể cập nhật đơn hàng.', sendJson('PATCH', data));

/**
 * Quản lý xử lý đơn: 'approve' (duyệt + trừ kho), 'cancel' (từ chối, hoàn kho nếu cần), 'deliver' (đã giao).
 * Server làm trong một giao dịch nên kho luôn khớp kể cả khi 2 Quản lý thao tác cùng lúc.
 */
export const orderAction = (id, action) =>
    request(`/orders/${encodeURIComponent(id)}/${action}`, 'Không thể cập nhật đơn hàng.', { method: 'POST' });

// ===== Email xác nhận (Google Apps Script Web app) =====
/**
 * Gửi email xác nhận đơn hàng tới email khách (script: setup/email-script/Code.gs)
 * @param {Object} params - { to_email, to_name, order_id, items: [{name, quantity, total}], order_total, ... }
 */
export async function sendOrderEmail(params) {
    const result = await postToScript(params);
    if (!result.ok) {
        throw new Error(`Gửi email lỗi: ${result.error}`);
    }
}

/**
 * Hỏi trợ lý AI (Gemini API qua Google Apps Script)
 * @param {{message: string, history: Array, products: Array}} params
 * @returns {Promise<{reply: string, productIds: string[]}>}
 */
export async function askAI(params) {
    const result = await postToScript({ action: 'chat', ...params })
        .catch(() => ({ ok: false, error: 'Không kết nối được trợ lý AI. Vui lòng thử lại.' }));
    if (!result.ok) throw new Error(result.error);
    return result;
}

/** Trạng thái Web app Apps Script: { ok, chatbot } — chatbot = đã đặt GEMINI_API_KEY */
export const getScriptStatus = () => fetch(SHOP.emailScriptUrl).then(response => response.json());

/** Gửi JSON tới Web app Apps Script, trả về { ok, ... } */
async function postToScript(params) {
    // text/plain để trình duyệt không gửi preflight CORS (Apps Script không trả lời OPTIONS)
    const response = await fetch(SHOP.emailScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(params)
    });
    return response.json().catch(() => ({ ok: false, error: `HTTP ${response.status}` }));
}
