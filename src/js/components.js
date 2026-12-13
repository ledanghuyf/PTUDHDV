/**
 * Components Module - Các hàm render component UI phía khách hàng
 * Mỗi hàm trả về chuỗi HTML để chèn vào trang. Mọi dữ liệu từ API đều được escape (sản phẩm do admin sửa được).
 */

import { SHOP, isBankConfigured } from './config.js';
import { isWished } from './wishlist.js';
import { pickHeroProducts } from './hero.js';

export const PAYMENT_METHODS = {
    cod: 'Thanh toán khi nhận hàng (COD)',
    bank: 'Chuyển khoản ngân hàng',
};

// Nội dung chuyển khoản để cửa hàng đối soát đơn: CS + mã đơn (`code`, hoặc id nếu đơn không có code)
export const transferContent = orderCode => `CS${orderCode}`;
export const orderCodeOf = order => order.code || order.id;

// Quy trình duyệt đơn: Chờ duyệt → (Admin duyệt, trừ kho) Đang giao hàng → Đã giao; hoặc Đã hủy
export const ORDER_STATUS = { PENDING: 'Chờ duyệt', SHIPPING: 'Đang giao hàng', DONE: 'Đã giao', CANCELLED: 'Đã hủy' };
// Các trạng thái chờ khác vẫn được xem là đơn chờ duyệt
const LEGACY_PENDING = ['Chờ xác nhận', 'Chờ chuyển khoản'];
export const isPendingOrder = order => order.status === ORDER_STATUS.PENDING || LEGACY_PENDING.includes(order.status);

// Địa chỉ cụ thể: 3–120 ký tự, có chữ hoặc số (ở nông thôn có thể không có số nhà, tên đường).
// Dùng chung cho thuộc tính pattern (cờ v) và kiểm tra JS (cờ u)
export const ADDRESS_LINE_PATTERN = String.raw`(?=.*[\p{L}\d])[\p{L}\d\s\/.,'\-]{3,120}`;

// Danh mục sản phẩm (id khớp với cột category của bảng products)
export const CATEGORIES = [
    { id: 'serum', name: 'Serum' },
    { id: 'kem-duong', name: 'Kem Dưỡng' },
    { id: 'sua-rua-mat', name: 'Sữa Rửa Mặt' },
    { id: 'chong-nang', name: 'Chống Nắng' },
    { id: 'mat-na', name: 'Mặt Nạ' },
    { id: 'toner', name: 'Toner' },
    { id: 'tay-trang', name: 'Tẩy Trang' },
    { id: 'son-moi', name: 'Son Môi' },
    { id: 'trang-diem', name: 'Trang Điểm' },
];

export const CATEGORY_NAMES = Object.fromEntries(CATEGORIES.map(c => [c.id, c.name]));

export const SORT_OPTIONS = [
    ['', 'Mặc định'],
    ['best-selling', 'Bán chạy nhất'],
    ['rating', 'Đánh giá cao'],
    ['discount', 'Giảm giá nhiều'],
    ['price-asc', 'Giá thấp → cao'],
    ['price-desc', 'Giá cao → thấp'],
];

/**
 * Format giá tiền sang định dạng VNĐ (VD: "750.000 ₫")
 */
export function formatPrice(price) {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
}

// Escape nội dung để chống XSS khi chèn vào innerHTML
export function escapeHtml(str) {
    return String(str ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Mô tả sản phẩm cho phép định dạng cơ bản; mọi thẻ/thuộc tính khác bị loại bỏ
const ALLOWED_TAGS = new Set(['H3', 'H4', 'P', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'BR']);
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE']);
export function sanitizeHtml(html) {
    const tpl = document.createElement('template'); // nội dung template không chạy script, không tải ảnh
    tpl.innerHTML = html;
    const clean = node => {
        for (const child of [...node.children]) {
            if (DROP_TAGS.has(child.tagName)) { child.remove(); continue; }
            clean(child);
            if (ALLOWED_TAGS.has(child.tagName)) [...child.attributes].forEach(a => child.removeAttribute(a.name));
            else child.replaceWith(...child.childNodes);
        }
    };
    clean(tpl.content);
    return tpl.innerHTML;
}

// % giảm so với giá gốc (0 nếu không giảm)
export const discountPercent = p => (p.originalPrice > p.price ? Math.round((1 - p.price / p.originalPrice) * 100) : 0);

function PriceTag(product) {
    const off = discountPercent(product);
    return `<span class="price-now">${formatPrice(product.price)}</span>`
        + (off ? `<span class="price-old">${formatPrice(product.originalPrice)}</span>` : '');
}

const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-9.3-9.2C1.5 8.1 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.8 1.2-1.7 2.8-2.8 4.8-2.8 3.6 0 5.7 3.6 4.5 6.8-1.8 4.6-9.3 9.2-9.3 9.2z"/></svg>';

export function WishButton(id, extraClass = '') {
    const wished = isWished(id);
    return `<button type="button" class="wish-btn ${extraClass}${wished ? ' is-wished' : ''}" data-wish="${escapeHtml(id)}"
                aria-pressed="${wished}" aria-label="${wished ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}">${HEART}</button>`;
}

/**
 * Dãy 5 sao, tô màu theo điểm trung bình (hỗ trợ sao lẻ)
 */
export function Stars(rating) {
    const value = Math.max(0, Math.min(5, Number(rating) || 0));
    return `<span class="stars" style="--rating:${value}" role="img" aria-label="${value.toFixed(1)} trên 5 sao"></span>`;
}

/**
 * Tóm tắt đánh giá: sao + điểm + số lượt
 */
export function RatingSummary(avgRating, reviewCount) {
    if (!reviewCount) return '<span class="rating-empty">Chưa có đánh giá</span>';
    return `${Stars(avgRating)}<span class="rating-value">${avgRating.toFixed(1)}</span><span class="rating-count">(${reviewCount} đánh giá)</span>`;
}

/**
 * Thẻ sản phẩm trong danh sách
 */
export function ProductCard(product) {
    const soldOut = product.stock <= 0;
    const off = discountPercent(product);
    const badges = soldOut
        ? '<span class="product-badge soldout-badge">Hết hàng</span>'
        : (off ? `<span class="product-badge sale-badge">-${off}%</span>` : '')
          + (product.isFeatured ? '<span class="product-badge featured-badge">Nổi bật</span>' : '');
    const link = `#/product/${encodeURIComponent(product.id)}`;

    return `
        <article class="product-card${soldOut ? ' is-soldout' : ''}" data-id="${escapeHtml(product.id)}">
            <div class="product-badges">${badges}</div>
            ${WishButton(product.id, 'wish-on-card')}
            <a class="product-media" href="${link}" tabindex="-1" aria-hidden="true">
                <img src="${escapeHtml(product.image)}" alt="" class="product-image" loading="lazy"
                     onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="product-image-fallback" style="display: none;">🧴</div>
            </a>
            <div class="product-info">
                <div class="product-brand">${escapeHtml(product.brand)}</div>
                <h3 class="product-name"><a href="${link}">${escapeHtml(product.name)}</a></h3>
                <div class="product-rating">${RatingSummary(product.avgRating || 0, product.reviewCount || 0)}</div>
                <p class="product-description-short">${escapeHtml(product.description_short)}</p>
                <div class="product-price">${PriceTag(product)}</div>
                <button class="btn add-to-cart-btn" data-id="${escapeHtml(product.id)}" ${soldOut ? 'disabled' : ''}>
                    ${soldOut ? 'Tạm hết hàng' : 'Thêm vào giỏ'}
                </button>
            </div>
        </article>
    `;
}

/**
 * Thanh danh mục dưới header (giống các web mỹ phẩm: Khuyến mãi + từng danh mục)
 */
export function CategoryBar() {
    return [
        '<a href="#/">Trang chủ</a>',
        '<a href="#/products?sort=discount" class="hot">🔥 Khuyến mãi</a>',
        '<a href="#/products">Tất cả sản phẩm</a>',
        ...CATEGORIES.map(c => `<a href="#/products?category=${c.id}">${c.name}</a>`),
    ].join('');
}

// Mốc giá nhanh ở bộ lọc: [giá trị, nhãn]
export const PRICE_RANGES = [
    ['', 'Tất cả'],
    ['0-200000', 'Dưới 200K'],
    ['200000-500000', '200K – 500K'],
    ['500000-', 'Trên 500K'],
];

/**
 * Bố cục trang sản phẩm: cột bộ lọc bên trái + thanh sắp xếp và lưới sản phẩm bên phải
 * @param {{category?:string, brand?:string, query?:string, sort?:string}} selected - Bộ lọc chọn sẵn
 * @param {string[]} brands - Danh sách thương hiệu
 * @param {Object<string, number>} counts - Số sản phẩm theo danh mục (khóa '' = tất cả)
 */
export function ProductListing(selected = {}, brands = [], counts = {}) {
    const radio = (name, value, label, checked, count) => `
        <label class="filter-option">
            <input type="radio" name="${name}" value="${escapeHtml(value)}" ${checked ? 'checked' : ''}>
            <span>${label}</span>${count !== undefined ? `<span class="filter-count">${count}</span>` : ''}
        </label>`;
    return `
        <div class="shop-layout">
            <aside class="filter-panel" aria-label="Bộ lọc sản phẩm">
                <details id="filter-details" ${window.innerWidth > 860 ? 'open' : ''}>
                    <summary>Bộ lọc</summary>
                    <div class="filter-group">
                        <label class="filter-title" for="search-input">Tìm trong danh sách</label>
                        <input type="search" id="search-input" placeholder="Tên hoặc thương hiệu..." value="${escapeHtml(selected.query || '')}">
                    </div>
                    <fieldset class="filter-group">
                        <legend class="filter-title">Danh mục</legend>
                        ${radio('f-category', '', 'Tất cả', !selected.category, counts[''])}
                        ${CATEGORIES.map(c => radio('f-category', c.id, c.name, c.id === selected.category, counts[c.id] || 0)).join('')}
                    </fieldset>
                    <div class="filter-group">
                        <label class="filter-title" for="brand-filter">Thương hiệu</label>
                        <select id="brand-filter">
                            <option value="">Tất cả thương hiệu</option>
                            ${brands.map(b => `<option value="${escapeHtml(b)}" ${b === selected.brand ? 'selected' : ''}>${escapeHtml(b)}</option>`).join('')}
                        </select>
                    </div>
                    <fieldset class="filter-group">
                        <legend class="filter-title">Khoảng giá</legend>
                        <div class="price-chips">
                            ${PRICE_RANGES.map(([v, l]) => `<label class="chip"><input type="radio" name="f-price" value="${v}" ${v === '' ? 'checked' : ''}><span>${l}</span></label>`).join('')}
                        </div>
                        <div class="price-inputs-inline">
                            <input type="number" id="min-price" placeholder="Từ ₫" min="0" step="10000" aria-label="Giá từ">
                            <span>–</span>
                            <input type="number" id="max-price" placeholder="Đến ₫" min="0" step="10000" aria-label="Giá đến">
                        </div>
                    </fieldset>
                    <div class="filter-group">
                        <label class="filter-option"><input type="checkbox" id="sale-only"><span>Đang giảm giá</span></label>
                        <label class="filter-option"><input type="checkbox" id="instock-only"><span>Còn hàng</span></label>
                    </div>
                    <button type="button" class="btn btn-secondary btn-block" id="clear-filters">Xóa bộ lọc</button>
                </details>
            </aside>

            <div class="shop-main">
                <div class="shop-toolbar">
                    <p class="result-count" id="result-count" aria-live="polite"></p>
                    <label class="sort-label">Sắp xếp
                        <select id="sort">
                            ${SORT_OPTIONS.map(([value, label]) => `<option value="${value}" ${value === selected.sort ? 'selected' : ''}>${label}</option>`).join('')}
                        </select>
                    </label>
                </div>
                <div class="products-grid" id="products-grid"></div>
                <div class="load-more-wrapper" id="load-more-wrapper">
                    <button class="btn btn-outline load-more-btn" id="load-more-btn">Xem thêm sản phẩm</button>
                </div>
            </div>
        </div>
    `;
}

export function EmptyResult() {
    return `<div class="empty-result">
        <p>Chưa tìm thấy sản phẩm phù hợp 🌸</p>
        <p>Thử từ khóa ngắn hơn (VD: "serum", "son"), hoặc bấm <strong>Xóa bộ lọc</strong> để xem tất cả.</p>
    </div>`;
}

/**
 * Trang danh sách sản phẩm
 */
export function ProductsPage(selected, brands, counts) {
    const title = selected.query ? `Kết quả cho "${escapeHtml(selected.query)}"`
        : selected.sort === 'discount' && !selected.category ? 'Khuyến mãi hot'
        : (CATEGORY_NAMES[selected.category] || (selected.brand ? escapeHtml(selected.brand) : 'Tất Cả Sản Phẩm'));
    return `
        <div class="container">
            <nav class="breadcrumb" aria-label="Breadcrumb">
                <a href="#/">Trang chủ</a><span>/</span><span aria-current="page">Sản phẩm</span>
            </nav>
            <h1 class="page-title">${title}</h1>
            ${ProductListing(selected, brands, counts)}
        </div>
    `;
}

/**
 * Trang chi tiết sản phẩm
 */
export function ProductDetail(product, reviews) {
    const categoryName = CATEGORY_NAMES[product.category] || 'Sản phẩm';
    const inStock = product.stock > 0;
    const off = discountPercent(product);
    const name = escapeHtml(product.name);

    return `
        <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="#/">Trang chủ</a><span>/</span>
            <a href="#/products?category=${encodeURIComponent(product.category)}">${categoryName}</a><span>/</span>
            <span aria-current="page">${name}</span>
        </nav>

        <div class="product-detail">
            <div class="product-detail-content">
                <div class="product-detail-image-wrapper">
                    ${off ? `<span class="product-badge sale-badge detail-sale">-${off}%</span>` : ''}
                    <img src="${escapeHtml(product.image)}" alt="${name}" class="product-detail-image"
                         onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                    <div class="product-detail-image product-image-fallback" style="display: none;">🧴</div>
                </div>

                <div class="product-detail-info">
                    <div class="product-brand">${escapeHtml(product.brand)}</div>
                    <h1 class="product-name">${name}</h1>
                    <div class="product-rating" id="rating-summary">${RatingSummary(product.avgRating || 0, product.reviewCount || 0)}</div>
                    <div class="product-price">${PriceTag(product)}
                        ${off ? `<span class="save-chip">Tiết kiệm ${formatPrice(product.originalPrice - product.price)}</span>` : ''}</div>
                    ${product.description_short && product.description_short !== product.description_long
                        ? `<p class="product-lead">${escapeHtml(product.description_short)}</p>` : ''}

                    <div class="stock-info">
                        ${inStock
                            ? `<span class="in-stock">${product.stock <= 5 ? `Chỉ còn ${product.stock} sản phẩm` : 'Còn hàng'}</span>`
                            : '<span class="out-of-stock">Tạm hết hàng</span>'}
                        ${product.soldCount ? `<span class="sold-count">Đã bán ${product.soldCount}</span>` : ''}
                    </div>

                    ${inStock ? `
                        <div class="purchase-row">
                            <div class="quantity-selector">
                                <label for="quantity-input" class="visually-hidden">Số lượng</label>
                                <button type="button" class="qty-step" data-step="-1" aria-label="Giảm số lượng">−</button>
                                <input type="number" id="quantity-input" value="1" min="1" max="${product.stock}">
                                <button type="button" class="qty-step" data-step="1" aria-label="Tăng số lượng">+</button>
                            </div>
                            <button class="btn btn-outline btn-add-to-cart" data-id="${escapeHtml(product.id)}">Thêm vào giỏ</button>
                            <button class="btn btn-buy-now" data-id="${escapeHtml(product.id)}">Mua ngay</button>
                        </div>
                    ` : ''}
                    <div class="detail-actions">${WishButton(product.id, 'wish-inline')}<span class="wish-label">${isWished(product.id) ? 'Đã lưu vào yêu thích' : 'Lưu vào yêu thích'}</span></div>

                    <ul class="product-perks">
                        <li>Hàng chính hãng</li>
                        <li>Thanh toán khi nhận hàng (COD) hoặc quét mã VietQR</li>
                        <li>Xác nhận đơn qua email · tra cứu đơn bằng mã đơn + số điện thoại</li>
                    </ul>
                    ${product.sourceUrl ? `
                        <p class="product-source">Thông tin, hình ảnh và giá tham khảo từ
                            <a href="${escapeHtml(product.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(product.sourceName || 'Pharmacity')}</a></p>` : ''}
                </div>
            </div>

            <section class="product-description">
                <h2>Mô tả sản phẩm</h2>
                ${DescriptionBody(product.description_long || product.description_short || 'Không có mô tả')}
            </section>

            <section class="reviews-section">
                <h2>Đánh giá của khách hàng</h2>
                <div class="reviews-layout">
                    <div class="reviews-list" id="reviews-list">${ReviewList(reviews)}</div>

                    <div class="review-form">
                        <h3>Viết đánh giá của bạn</h3>
                        <form id="review-form" data-product-id="${escapeHtml(product.id)}">
                            <div class="form-group">
                                <label for="review-author">Tên của bạn <span class="required">*</span></label>
                                <input type="text" id="review-author" name="author" required maxlength="60" placeholder="Nhập tên của bạn">
                            </div>
                            <div class="form-group">
                                <label for="review-rating">Đánh giá <span class="required">*</span></label>
                                <select id="review-rating" name="rating" required>
                                    <option value="5">★★★★★ — Xuất sắc</option>
                                    <option value="4">★★★★ — Tốt</option>
                                    <option value="3">★★★ — Trung bình</option>
                                    <option value="2">★★ — Kém</option>
                                    <option value="1">★ — Rất kém</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="review-comment">Nhận xét <span class="required">*</span></label>
                                <textarea id="review-comment" name="comment" required maxlength="1000" rows="4"
                                          placeholder="Chia sẻ trải nghiệm của bạn về sản phẩm..."></textarea>
                            </div>
                            <button type="submit" class="btn">Gửi đánh giá</button>
                        </form>
                    </div>
                </div>
            </section>
        </div>

        <section class="related-products" id="related-products"></section>
    `;
}

// Mô tả sản phẩm trong CSDL là văn bản thường hoặc HTML (h3, p, ul, li, strong...) do cửa hàng soạn
function DescriptionBody(text) {
    const body = text.trim().startsWith('<') ? sanitizeHtml(text) : `<p>${escapeHtml(text)}</p>`;
    return `<div class="description-body">${body}</div>`;
}

export function ReviewList(reviews) {
    return reviews.length > 0
        ? reviews.map(ReviewItem).join('')
        : '<p class="no-reviews">Chưa có đánh giá nào. Hãy là người đầu tiên đánh giá sản phẩm này!</p>';
}

/**
 * Một đánh giá
 */
export function ReviewItem(review) {
    const date = new Date(review.timestamp).toLocaleDateString('vi-VN', { year: 'numeric', month: 'long', day: 'numeric' });
    const author = escapeHtml(review.author);

    return `
        <div class="review-item">
            <div class="review-header">
                <span class="review-avatar" aria-hidden="true">${escapeHtml(String(review.author || '?').trim().charAt(0).toUpperCase())}</span>
                <div>
                    <span class="review-author">${author}</span>
                    <div class="review-meta">${Stars(review.rating)}<span class="review-date">${date}</span></div>
                </div>
            </div>
            <p class="review-comment">${escapeHtml(review.comment)}</p>
        </div>
    `;
}

/**
 * Một dòng trong giỏ hàng
 */
export function CartItem(item) {
    const atStockLimit = item.stock !== undefined && item.quantity >= item.stock;
    const id = escapeHtml(item.id);
    const link = `#/product/${encodeURIComponent(item.id)}`;

    return `
        <div class="cart-item" data-id="${id}">
            <a href="${link}" class="cart-item-media">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="cart-item-image"
                     onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                <div class="cart-item-image-fallback" style="display: none;">🧴</div>
            </a>

            <div class="cart-item-info">
                <div class="cart-item-brand">${escapeHtml(item.brand)}</div>
                <h3 class="cart-item-name"><a href="${link}">${escapeHtml(item.name)}</a></h3>
                <div class="cart-item-price">${formatPrice(item.price)}</div>
            </div>

            <div class="cart-item-actions">
                <div class="quantity-controls">
                    <button class="quantity-btn decrease-btn" data-id="${id}" ${item.quantity <= 1 ? 'disabled' : ''} aria-label="Giảm">−</button>
                    <span class="quantity-display">${item.quantity}</span>
                    <button class="quantity-btn increase-btn" data-id="${id}" ${atStockLimit ? 'disabled' : ''} aria-label="Tăng">+</button>
                </div>
                <div class="cart-item-total">${formatPrice(item.price * item.quantity)}</div>
                <button class="remove-btn" data-id="${id}">Xóa</button>
            </div>
        </div>
    `;
}

export function EmptyCart() {
    return `
        <div class="cart-empty">
            <div class="empty-cart-icon">
                <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                    <path d="M16 16H12C9.79 16 8 17.79 8 20V22L13 52C13.37 54.95 15.85 57 18.83 57H45.17C48.15 57 50.63 54.95 51 52L56 22V20C56 17.79 54.21 16 52 16H48" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
                    <path d="M24 16V12C24 7.58 27.58 4 32 4C36.42 4 40 7.58 40 12V16" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
                    <path d="M16 16H48" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
                </svg>
            </div>
            <h2>Giỏ hàng của bạn đang trống</h2>
            <p>Hãy thêm vài món xinh xắn vào giỏ nhé 💄</p>
            <a href="#/products" class="btn">Khám phá sản phẩm</a>
        </div>
    `;
}

/**
 * Thanh tiến độ miễn phí vận chuyển — khuyến khích mua thêm cho đủ ngưỡng
 */
function FreeShipProgress(totals, threshold) {
    if (!threshold) return '';
    const pct = Math.min(100, Math.round((totals.subtotal / threshold) * 100));
    return `
        <div class="freeship">
            <p>${totals.freeShipRemaining > 0
                ? `Mua thêm <strong>${formatPrice(totals.freeShipRemaining)}</strong> để được <strong>miễn phí vận chuyển</strong> 🚚`
                : '🎉 Đơn của bạn được <strong>miễn phí vận chuyển</strong>!'}</p>
            <div class="freeship-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><span style="width:${pct}%"></span></div>
        </div>
    `;
}

function TotalsRows(totals, couponCode = '') {
    return `
        <div class="summary-row"><span>Tạm tính</span><span>${formatPrice(totals.subtotal)}</span></div>
        ${totals.discount ? `<div class="summary-row discount-row"><span>Giảm giá${couponCode ? ` (${escapeHtml(couponCode)})` : ''}</span><span>−${formatPrice(totals.discount)}</span></div>` : ''}
        <div class="summary-row"><span>Phí vận chuyển</span><span>${totals.shippingFee ? formatPrice(totals.shippingFee) : '<span class="free-text">Miễn phí</span>'}</span></div>
        <div class="summary-row total-row"><span>Tổng cộng</span><span class="cart-total">${formatPrice(totals.total)}</span></div>
    `;
}

/**
 * Trang giỏ hàng có sản phẩm
 */
export function CartPage(cartItems, totals, itemCount, settings) {
    return `
        <h1 class="page-title">Giỏ hàng của bạn</h1>
        <div class="cart-layout">
            <div class="cart-items" id="cart-items">
                ${cartItems.map(CartItem).join('')}
                <a href="#/products" class="continue-link">← Tiếp tục mua sắm</a>
            </div>
            <aside class="cart-summary">
                <h3>Tóm tắt đơn hàng (${itemCount} sản phẩm)</h3>
                ${FreeShipProgress(totals, settings.freeShipThreshold)}
                ${TotalsRows(totals)}
                <p class="summary-note">Có mã giảm giá? Nhập ở bước đặt hàng.</p>
                <a href="#/checkout" class="btn btn-checkout">Tiến hành đặt hàng</a>
                <button class="btn btn-secondary" id="clear-cart-btn">Xóa giỏ hàng</button>
            </aside>
        </div>
    `;
}

/**
 * Khung tóm tắt đơn ở trang thanh toán (vẽ lại khi áp dụng/bỏ mã giảm giá)
 */
export function CheckoutSummary(cartItems, totals, coupon, settings) {
    return `
        <h3>Đơn hàng (${cartItems.length} sản phẩm)</h3>
        <div class="order-items">${cartItems.map(OrderLine).join('')}</div>
        <div class="coupon-box">
            ${coupon
                ? `<div class="coupon-applied"><span>🎟️ <strong>${escapeHtml(coupon.code)}</strong> — ${escapeHtml(coupon.description || 'Đã áp dụng')}</span>
                       <button type="button" class="link-btn" id="coupon-remove">Bỏ mã</button></div>`
                : `<label for="coupon-input">Mã giảm giá</label>
                   <div class="coupon-row">
                       <input type="text" id="coupon-input" maxlength="30" placeholder="VD: WELCOME10" autocomplete="off">
                       <button type="button" class="btn btn-outline" id="coupon-apply">Áp dụng</button>
                   </div>`}
        </div>
        ${FreeShipProgress(totals, settings.freeShipThreshold)}
        <div class="order-totals">${TotalsRows(totals, coupon && coupon.code)}</div>
    `;
}

/**
 * Trang thanh toán
 */
export function CheckoutPage(cartItems, totals, orderCode, settings) {
    const bankReady = isBankConfigured();
    return `
        <nav class="breadcrumb" aria-label="Breadcrumb">
            <a href="#/cart">Giỏ hàng</a><span>/</span><span aria-current="page">Thanh toán</span>
        </nav>
        <h1 class="page-title">Thông tin đặt hàng</h1>

        <div class="checkout-content">
            <form id="checkout-form" class="checkout-form">
                <h3>Thông tin giao hàng</h3>
                <div class="form-group">
                    <label for="customer-name">Họ và tên <span class="required">*</span></label>
                    <input type="text" id="customer-name" name="name" required maxlength="80" autocomplete="name" placeholder="Nhập họ và tên của bạn">
                </div>
                <div class="form-row">
                    <div class="form-group">
                        <label for="customer-phone">Số điện thoại <span class="required">*</span></label>
                        <input type="tel" id="customer-phone" name="phone" required pattern="0[0-9]{9,10}" inputmode="numeric" autocomplete="tel" placeholder="VD: 0901234567"
                               data-pattern-message="Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số (VD: 0901234567).">
                    </div>
                    <div class="form-group">
                        <label for="customer-email">Email <span class="optional">(không bắt buộc, để nhận email xác nhận)</span></label>
                        <input type="email" id="customer-email" name="email" maxlength="100" autocomplete="email" placeholder="ten@gmail.com">
                    </div>
                </div>
                <fieldset class="address-fields">
                    <legend>Địa chỉ giao hàng <span class="required">*</span></legend>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="addr-province">Tỉnh/Thành phố <span class="required">*</span></label>
                            <select id="addr-province" name="province" required disabled>
                                <option value="">Đang tải...</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="addr-ward">Phường/Xã <span class="required">*</span></label>
                            <select id="addr-ward" name="ward" required disabled>
                                <option value="">Chọn Tỉnh/Thành phố trước</option>
                            </select>
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="addr-line">Địa chỉ cụ thể <span class="required">*</span></label>
                        <input type="text" id="addr-line" name="addressLine" required maxlength="120" autocomplete="street-address"
                               pattern="${ADDRESS_LINE_PATTERN}" placeholder="Số nhà, tên đường, thôn/ấp, tòa nhà... (VD: 12A Nguyễn Huệ, Ấp 3)"
                               data-pattern-message="Nhập ít nhất 3 ký tự gồm chữ hoặc số, có thể dùng / . , - (VD: 12A Nguyễn Huệ, Ấp Bình An).">
                    </div>
                    <p class="address-note">Theo đơn vị hành chính mới (từ 01/07/2025): 34 tỉnh/thành, không còn cấp quận/huyện.</p>
                    <p class="address-error hidden" id="address-error" role="alert">
                        Không tải được danh sách địa chỉ. <button type="button" class="link-btn" id="address-retry">Thử lại</button>
                    </p>
                </fieldset>

                <div class="form-group">
                    <label for="customer-note">Ghi chú cho cửa hàng <span class="optional">(không bắt buộc)</span></label>
                    <textarea id="customer-note" name="note" rows="2" maxlength="300" placeholder="VD: Giao giờ hành chính, gọi trước khi giao..."></textarea>
                </div>

                <fieldset class="payment-methods">
                    <legend>Phương thức thanh toán</legend>
                    <label class="payment-option">
                        <input type="radio" name="payment" value="cod" checked>
                        <span class="payment-title">Thanh toán khi nhận hàng (COD)</span>
                        <span class="payment-desc">Trả tiền mặt cho nhân viên giao hàng.</span>
                    </label>
                    <label class="payment-option${bankReady ? '' : ' is-disabled'}">
                        <input type="radio" name="payment" value="bank" ${bankReady ? '' : 'disabled'}>
                        <span class="payment-title">Chuyển khoản ngân hàng (VietQR)</span>
                        <span class="payment-desc">${bankReady
                            ? 'Hiện ngay mã VietQR với đúng số tiền và nội dung đơn để quét bằng app ngân hàng.'
                            : 'Cửa hàng chưa thiết lập tài khoản nhận tiền.'}</span>
                    </label>
                </fieldset>
                ${bankReady ? `<div id="bank-qr-panel" hidden>${BankTransferBox({ code: orderCode, totalAmount: totals.total })}</div>` : ''}
                <div class="form-actions">
                    <a href="#/cart" class="btn btn-secondary">Quay lại giỏ hàng</a>
                    <button type="submit" class="btn btn-submit-order">Xác nhận đặt hàng</button>
                </div>
                <p class="submit-hint" id="submit-hint" aria-live="polite"></p>
                <p class="approval-note">Đơn hàng sẽ ở trạng thái <strong>Chờ duyệt</strong>; cửa hàng kiểm tra và duyệt xong mới đóng gói, giao hàng.
                    Bạn có thể <a href="#/tra-cuu">tra cứu đơn</a> bất cứ lúc nào.</p>
            </form>

            <aside class="order-summary" id="checkout-summary">${CheckoutSummary(cartItems, totals, null, settings)}</aside>
        </div>
    `;
}

function OrderLine(item) {
    return `
        <div class="order-item">
            <div class="order-item-info">
                <span class="order-item-name">${escapeHtml(item.name)}</span>
                <span class="order-item-quantity">${formatPrice(item.price)} × ${item.quantity}</span>
            </div>
            <span class="order-item-price">${formatPrice(item.price * item.quantity)}</span>
        </div>
    `;
}

/**
 * Ô hướng dẫn chuyển khoản kèm mã VietQR (đã điền sẵn số tiền + nội dung)
 */
export function BankTransferBox(order) {
    if (!isBankConfigured()) {
        return '<div class="bank-box"><p>Cửa hàng chưa thiết lập tài khoản nhận tiền. Vui lòng liên hệ hotline để được hướng dẫn thanh toán.</p></div>';
    }
    const { bankId, bankName, accountNo, accountName } = SHOP.bank;
    const content = transferContent(orderCodeOf(order));
    // Quick Link của VietQR.io: ảnh QR chuẩn NAPAS 247, miễn phí, không cần API key
    const qr = `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(accountNo)}-compact2.png`
        + `?amount=${order.totalAmount}&addInfo=${encodeURIComponent(content)}&accountName=${encodeURIComponent(accountName)}`;
    const copy = value => `<button type="button" class="copy-btn" data-copy="${escapeHtml(value)}">Sao chép</button>`;

    return `
        <div class="bank-box">
            <img class="bank-qr" src="${qr}" alt="Mã VietQR chuyển khoản ${formatPrice(order.totalAmount)}" width="220" height="220">
            <div class="bank-info">
                <h3>Quét mã để chuyển khoản</h3>
                <dl>
                    <dt>Ngân hàng</dt><dd>${escapeHtml(bankName || bankId)}</dd>
                    <dt>Số tài khoản</dt><dd><strong>${escapeHtml(accountNo)}</strong> ${copy(accountNo)}</dd>
                    <dt>Chủ tài khoản</dt><dd>${escapeHtml(accountName)}</dd>
                    <dt>Số tiền</dt><dd><strong>${formatPrice(order.totalAmount)}</strong> ${copy(order.totalAmount)}</dd>
                    <dt>Nội dung</dt><dd><strong id="transfer-content">${escapeHtml(content)}</strong> ${copy(content)}</dd>
                </dl>
                <p class="bank-note">Mở app ngân hàng bất kỳ → Quét QR: số tiền và nội dung được điền sẵn. Chuyển khoản nhanh 24/7 qua NAPAS,
                    hầu hết ngân hàng miễn phí khi chuyển qua app. Vui lòng giữ đúng nội dung để cửa hàng đối soát đơn.</p>
            </div>
        </div>
    `;
}

/**
 * Thanh tiến trình trạng thái đơn: Chờ duyệt → Đang giao → Đã giao
 */
export function OrderTimeline(order) {
    if (order.status === ORDER_STATUS.CANCELLED) {
        return '<div class="order-timeline is-cancelled"><span class="timeline-cancel">Đơn hàng đã bị hủy. Liên hệ hotline nếu bạn cần hỗ trợ.</span></div>';
    }
    const steps = ['Đã đặt hàng', ORDER_STATUS.PENDING, ORDER_STATUS.SHIPPING, ORDER_STATUS.DONE];
    const current = order.status === ORDER_STATUS.DONE ? 3 : order.status === ORDER_STATUS.SHIPPING ? 2 : 1;
    return `
        <ol class="order-timeline" aria-label="Trạng thái đơn hàng">
            ${steps.map((s, i) => `<li class="${i < current ? 'done' : i === current ? 'current' : ''}"${i === current ? ' aria-current="step"' : ''}>
                <span class="dot" aria-hidden="true">${i < current ? '✓' : i + 1}</span><span>${s}</span></li>`).join('')}
        </ol>
    `;
}

function OrderDetailCard(order) {
    const date = new Date(order.timestamp).toLocaleString('vi-VN');
    const info = order.customerInfo || {};
    const subtotal = order.subtotal ?? order.totalAmount;
    return `
        <div class="order-detail-card">
            <div class="order-meta">
                <div><span>Mã đơn hàng</span><strong id="order-code">#${escapeHtml(orderCodeOf(order))}</strong></div>
                <div><span>Thời gian</span><strong>${date}</strong></div>
                <div><span>Thanh toán</span><strong id="order-payment">${PAYMENT_METHODS[order.paymentMethod] || PAYMENT_METHODS.cod}</strong></div>
                <div><span>Trạng thái</span><strong>${escapeHtml(order.status || ORDER_STATUS.PENDING)}</strong></div>
            </div>
            <div class="order-customer">
                <p><strong>${escapeHtml(info.name)}</strong> · ${escapeHtml(info.phone)}${info.email ? ` · ${escapeHtml(info.email)}` : ''}</p>
                <p>${escapeHtml(info.address)}</p>
                ${info.note ? `<p class="order-note">Ghi chú: ${escapeHtml(info.note)}</p>` : ''}
            </div>
            <div class="order-items">${(order.items || []).map(OrderLine).join('')}</div>
            <div class="order-totals">
                ${order.subtotal !== undefined ? TotalsRows({ subtotal, discount: order.discount || 0, shippingFee: order.shippingFee || 0, total: order.totalAmount }, order.couponCode) : `
                <div class="summary-row total-row"><span>Tổng cộng</span><span class="cart-total">${formatPrice(order.totalAmount)}</span></div>`}
            </div>
        </div>
    `;
}

export function OrderSuccess(order) {
    const info = order.customerInfo || {};
    const isBank = order.paymentMethod === 'bank';
    const unpaidBank = isBank && order.paymentStatus !== 'Đã thanh toán' && order.status !== ORDER_STATUS.CANCELLED;
    return `
        <div class="order-success">
            <div class="success-icon" aria-hidden="true">✓</div>
            <h1 class="page-title">Đặt hàng thành công!</h1>
            <p class="success-lead">Cảm ơn bạn đã mua sắm tại ${escapeHtml(SHOP.name)} 💖
                ${isPendingOrder(order) ? 'Đơn hàng đang <strong>chờ cửa hàng duyệt</strong>, duyệt xong sẽ được đóng gói và giao ngay.' : ''}
                ${unpaidBank ? 'Vui lòng quét mã bên dưới để chuyển khoản (nếu chưa chuyển).' : ''}</p>
            ${order.emailSent ? `<p class="email-status" id="email-status">Email xác nhận đã được gửi tới <strong>${escapeHtml(info.email)}</strong>.</p>` : ''}
            ${OrderTimeline(order)}

            ${unpaidBank ? BankTransferBox(order) : ''}
            ${OrderDetailCard(order)}

            <p class="lookup-hint">Lưu lại mã đơn <strong>#${escapeHtml(orderCodeOf(order))}</strong> để <a href="#/tra-cuu">tra cứu đơn hàng</a> bằng số điện thoại.</p>
            <a href="#/products" class="btn">Tiếp tục mua sắm</a>
        </div>
    `;
}

/**
 * Trang tra cứu đơn: nhập mã đơn + số điện thoại đặt hàng
 */
export function OrderLookupPage(code = '') {
    return `
        <div class="lookup-page">
            <h1 class="page-title">Tra cứu đơn hàng</h1>
            <p class="lookup-lead">Nhập mã đơn (trong email xác nhận hoặc trang đặt hàng thành công) và số điện thoại đã dùng khi đặt.</p>
            <form id="lookup-form" class="checkout-form lookup-form">
                <div class="form-row">
                    <div class="form-group">
                        <label for="lookup-code">Mã đơn hàng</label>
                        <input type="text" id="lookup-code" name="code" required maxlength="30" value="${escapeHtml(code)}" placeholder="VD: K7M2QXAB" autocomplete="off">
                    </div>
                    <div class="form-group">
                        <label for="lookup-phone">Số điện thoại</label>
                        <input type="tel" id="lookup-phone" name="phone" required pattern="0[0-9]{9,10}" inputmode="numeric" placeholder="VD: 0901234567"
                               data-pattern-message="Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.">
                    </div>
                </div>
                <button type="submit" class="btn">Tra cứu</button>
            </form>
            <div id="lookup-result" aria-live="polite"></div>
        </div>
    `;
}

export function OrderLookupResult(order) {
    if (!order) return '<p class="empty-result">Không tìm thấy đơn hàng khớp với mã đơn và số điện thoại. Bạn kiểm tra lại giúp nhé.</p>';
    const unpaidBank = order.paymentMethod === 'bank' && order.paymentStatus !== 'Đã thanh toán' && order.status !== ORDER_STATUS.CANCELLED;
    return `${OrderTimeline(order)}${unpaidBank ? BankTransferBox(order) : ''}${OrderDetailCard(order)}`;
}

/**
 * Trang sản phẩm yêu thích
 */
export function WishlistPage(products) {
    return `
        <div class="container">
            <h1 class="page-title">Sản phẩm yêu thích</h1>
            ${products.length
                ? `<div class="products-grid">${products.map(ProductCard).join('')}</div>`
                : `<div class="cart-empty">
                       <div class="empty-cart-icon wish-empty">${HEART}</div>
                       <h2>Chưa có sản phẩm yêu thích</h2>
                       <p>Bấm vào biểu tượng trái tim trên sản phẩm để lưu lại và mua sau nhé.</p>
                       <a href="#/products" class="btn">Khám phá sản phẩm</a>
                   </div>`}
        </div>
    `;
}

/**
 * Ảnh banner: tối đa 5 sản phẩm còn hàng (ảnh chụp thật) trên sân khấu — món đầu đứng trên bục giữa.
 * Quản lý chọn ở Cài đặt (heroProducts); hero.js cắt khoảng trắng để chân sản phẩm chạm bục/sàn.
 * Ảnh nền trắng hoà vào nền nhờ mix-blend-mode: multiply (CSS), nên ô chứa không được có z-index/transform.
 */
function HeroShowcase(products, ids) {
    const picks = pickHeroProducts(products, ids);
    if (!picks.length) return '';
    const [main] = picks;
    const slots = ['center', 'left', 'right', 'back-left', 'back-right'];
    const item = (p, slot) => { // món giữa không gắn huy hiệu: thẻ giá đã ghi % giảm
        const off = discountPercent(p);
        return `
        <div class="hero-slot slot-${slot}"><div class="hp-fit">
            <a class="hero-product" href="#/product/${encodeURIComponent(p.id)}" aria-label="${escapeHtml(p.name)}" title="${escapeHtml(p.name)}">
                <img src="${escapeHtml(p.image)}" alt="" decoding="async"${slot === 'center' ? ' fetchpriority="high"' : ''}>
            </a>
            ${off > 0 && slot !== 'center' ? `<span class="hero-badge" aria-hidden="true">-${off}%</span>` : ''}
        </div></div>`;
    };
    // thứ tự vẽ: hàng sau trước, giữa, rồi hàng trước (không dùng z-index vì sẽ làm mất hoà nền)
    const order = [3, 4, 0, 1, 2].filter(i => picks[i]);
    const mainOff = discountPercent(main);
    return `
        <div class="hero-stage" aria-hidden="true">
            <span class="stage-arch"></span>
            <span class="sparkle sp-1">✦</span><span class="sparkle sp-2">✦</span><span class="sparkle sp-3">✦</span>
            <span class="stage-floor"></span><span class="podium podium-center"></span>
        </div>
        ${order.map(i => item(picks[i], slots[i])).join('')}
        <a class="hero-price-tag" href="#/product/${encodeURIComponent(main.id)}">
            <span class="tag-brand">${escapeHtml(main.brand)}</span>
            <span class="tag-name">${escapeHtml(main.name)}</span>
            <span class="tag-price">${formatPrice(main.price)}${mainOff > 0 ? ` <s>${formatPrice(main.originalPrice)}</s> <em class="tag-off">-${mainOff}%</em>` : ''}</span>
            <span class="tag-cta">Mua ngay →</span>
        </a>`;
}

/**
 * Dải cam kết dịch vụ ngay dưới banner
 */
function ServiceStrip(settings) {
    const icon = d => `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">${d}</svg>`;
    const items = [
        [icon('<path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.5 12l2.5 2.5 4.5-5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'),
            'Chính hãng 100%', 'Nguồn hàng rõ ràng, ghi rõ nơi tham khảo'],
        [icon('<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7" cy="17.5" r="1.8" stroke="currentColor" stroke-width="1.6"/><circle cx="17.5" cy="17.5" r="1.8" stroke="currentColor" stroke-width="1.6"/>'),
            settings.freeShipThreshold ? `Freeship đơn từ ${formatPrice(settings.freeShipThreshold)}` : 'Giao hàng toàn quốc',
            settings.shippingFee ? `Phí ship ${formatPrice(settings.shippingFee)} cho đơn nhỏ hơn` : 'Miễn phí vận chuyển'],
        [icon('<rect x="4" y="4" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><rect x="14" y="4" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><rect x="4" y="14" width="6" height="6" rx="1" stroke="currentColor" stroke-width="1.7"/><path d="M14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2" stroke="currentColor" stroke-width="1.7"/>'),
            'COD hoặc quét VietQR', 'Thanh toán khi nhận hoặc chuyển khoản nhanh'],
        [icon('<circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="1.7"/><path d="M16 16l4 4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>'),
            'Tra cứu đơn dễ dàng', 'Chỉ cần mã đơn + số điện thoại'],
    ];
    return `
        <section class="service-strip">
            <div class="container service-grid">
                ${items.map(([svg, title, sub]) => `<div class="service-item"><span class="service-icon">${svg}</span><div><strong>${escapeHtml(title)}</strong><span>${escapeHtml(sub)}</span></div></div>`).join('')}
            </div>
        </section>
    `;
}

/**
 * 3 ô khuyến mãi theo nhóm, dùng ảnh sản phẩm giảm nhiều nhất của nhóm
 */
function PromoTiles(products) {
    const groups = [
        { title: 'Son & Trang điểm', sub: 'Son kem, tint, cushion, mascara', cats: ['son-moi', 'trang-diem'], href: '#/products?category=son-moi', tone: 'tile-rose' },
        { title: 'Dưỡng da chuyên sâu', sub: 'Serum · Kem dưỡng · Toner · Mặt nạ', cats: ['serum', 'kem-duong', 'toner', 'mat-na'], href: '#/products?category=serum', tone: 'tile-peach' },
        { title: 'Chống nắng & Làm sạch', sub: 'Kem chống nắng, sữa rửa mặt, tẩy trang', cats: ['chong-nang', 'sua-rua-mat', 'tay-trang'], href: '#/products?category=chong-nang', tone: 'tile-mint' },
    ];
    const tiles = groups.map(g => {
        const list = products.filter(p => g.cats.includes(p.category) && p.stock > 0);
        const best = [...list].sort((a, b) => discountPercent(b) - discountPercent(a))[0];
        const off = best ? discountPercent(best) : 0;
        return `
            <a class="promo-tile ${g.tone}" href="${g.href}">
                <div class="promo-text">
                    <span class="promo-kicker">${off ? `Giảm đến ${off}%` : `${list.length} sản phẩm`}</span>
                    <h3>${g.title}</h3>
                    <p>${g.sub}</p>
                    <span class="promo-cta">Mua ngay →</span>
                </div>
                ${best ? `<img src="${escapeHtml(best.image)}" alt="" loading="lazy">` : ''}
            </a>`;
    });
    return `<section class="container promo-tiles">${tiles.join('')}</section>`;
}

/**
 * Trang chủ
 * @param {Object} settings - Nội dung banner do Quản lý chỉnh (bảng settings)
 * @param {string[]} brands - Thương hiệu cho dải chạy ngang
 * @param {Array} products - Sản phẩm (để dựng ô khuyến mãi)
 */
export function HomePage(settings, brands = [], products = []) {
    const words = (settings.heroRotating || []).filter(Boolean);
    const freeShip = settings.freeShipThreshold ? `Freeship từ ${Math.round(settings.freeShipThreshold / 1000)}K` : 'Giao hàng toàn quốc';
    // Dải thương hiệu nhân đôi để chạy vòng liền mạch
    const marquee = brands.map(b => `<a href="#/products?brand=${encodeURIComponent(b)}">${escapeHtml(b)}</a>`).join('<span aria-hidden="true">✦</span>');

    return `
        <section class="hero-section">
            <span class="hero-blob blob-1" aria-hidden="true"></span>
            <span class="hero-blob blob-2" aria-hidden="true"></span>
            <span class="hero-blob blob-3" aria-hidden="true"></span>
            <div class="container hero-container">
                <div class="hero-content">
                    <span class="hero-eyebrow">${escapeHtml(settings.heroEyebrow)}</span>
                    <h1 class="hero-title">${escapeHtml(settings.heroTitle)}<br>
                        <em>cho <span class="hero-rotator" id="hero-rotator" data-words="${escapeHtml(JSON.stringify(words))}">${escapeHtml(words[0] || 'làn da rạng rỡ')}</span></em></h1>
                    <p class="hero-subtitle">${escapeHtml(settings.heroSubtitle)}</p>
                    <div class="hero-actions">
                        <a href="#/products" class="btn btn-lg hero-cta">Mua sắm ngay</a>
                        <a href="#/products?sort=discount" class="btn btn-lg btn-light">Xem khuyến mãi</a>
                    </div>
                </div>
                <div class="hero-visual">
                    ${HeroShowcase(products, settings.heroProducts)}
                    <span class="hero-chip chip-1" aria-hidden="true">💯 Chính hãng</span>
                    <span class="hero-chip chip-2" aria-hidden="true">🚚 ${escapeHtml(freeShip)}</span>
                </div>
            </div>
            <svg class="hero-wave" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 40c240 40 480 40 720 10s480-50 720-10v40H0z" fill="currentColor"/>
            </svg>
        </section>

        ${ServiceStrip(settings)}
        ${PromoTiles(products)}

        <section class="band band-deal sale-section">
            <div class="container">
                <div class="section-head">
                    <h2 class="section-title">Deal hot hôm nay 🔥</h2>
                    <a href="#/products?sort=discount" class="see-all">Xem tất cả ưu đãi →</a>
                </div>
                <div class="products-grid" id="sale-product-list"></div>
            </div>
        </section>

        ${brands.length ? `
        <section class="brand-strip" aria-label="Thương hiệu đang bán">
            <div class="brand-track"><div class="brand-row">${marquee}</div><div class="brand-row" aria-hidden="true">${marquee}</div></div>
        </section>` : ''}

        <section class="band recommend-section">
            <div class="container">
                <div class="section-head">
                    <h2 class="section-title">Gợi ý cho bạn</h2>
                    <a href="#/products" class="see-all">Xem tất cả →</a>
                </div>
                <div class="products-grid" id="recommend-list"></div>
                <div class="load-more-wrapper"><a href="#/products" class="btn btn-outline">Xem tất cả 100+ sản phẩm</a></div>
            </div>
        </section>
    `;
}

// ===================== Đăng nhập / Đăng ký / Tài khoản =====================

/**
 * Trang đăng nhập + đăng ký (2 tab)
 * @param {'login'|'register'} mode
 */
export function AuthPage(mode = 'login') {
    const isLogin = mode === 'login';
    // Nút Google do thư viện của Google vẽ vào #google-signin-btn (main.js), ẩn khi chưa cấu hình Client ID
    const social = `
                    <div class="social-login" id="social-login" hidden>
                        <div class="google-signin-btn" id="google-signin-btn"></div>
                        <p class="auth-divider"><span>hoặc ${isLogin ? 'đăng nhập' : 'đăng ký'} bằng email</span></p>
                    </div>`;
    return `
        <div class="auth-page">
            <div class="auth-card">
                <div class="auth-tabs" role="tablist">
                    <a href="#/dang-nhap" role="tab" class="${isLogin ? 'active' : ''}" aria-selected="${isLogin}">Đăng nhập</a>
                    <a href="#/dang-ky" role="tab" class="${isLogin ? '' : 'active'}" aria-selected="${!isLogin}">Đăng ký</a>
                </div>
                ${isLogin ? `
                <form id="login-form" class="auth-form">
                    <h1 class="auth-title">Chào mừng trở lại 💕</h1>
                    <p class="auth-lead">Đăng nhập để đặt hàng nhanh hơn và xem lại đơn đã mua. Quản lý cửa hàng cũng đăng nhập tại đây.</p>
                    ${social}
                    <div class="form-group">
                        <label for="login-id">Email, số điện thoại hoặc tên tài khoản</label>
                        <input type="text" id="login-id" name="identifier" required autocomplete="username" placeholder="VD: ten@gmail.com">
                    </div>
                    <div class="form-group">
                        <label for="login-password">Mật khẩu</label>
                        <div class="password-field">
                            <input type="password" id="login-password" name="password" required autocomplete="current-password" placeholder="Nhập mật khẩu">
                            <button type="button" class="toggle-password" aria-label="Hiện mật khẩu">Hiện</button>
                        </div>
                    </div>
                    <button type="submit" class="btn btn-block">Đăng nhập</button>
                    <p class="auth-switch">Chưa có tài khoản? <a href="#/dang-ky">Đăng ký ngay</a></p>
                </form>` : `
                <form id="register-form" class="auth-form">
                    <h1 class="auth-title">Tạo tài khoản mới ✨</h1>
                    <p class="auth-lead">Lưu thông tin giao hàng, xem lịch sử đơn và nhận ưu đãi dành cho thành viên.</p>
                    ${social}
                    <div class="form-group">
                        <label for="reg-name">Họ và tên <span class="required">*</span></label>
                        <input type="text" id="reg-name" name="name" required maxlength="80" autocomplete="name">
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="reg-email">Email <span class="required">*</span></label>
                            <input type="email" id="reg-email" name="email" required maxlength="100" autocomplete="email" placeholder="ten@gmail.com">
                        </div>
                        <div class="form-group">
                            <label for="reg-phone">Số điện thoại <span class="required">*</span></label>
                            <input type="tel" id="reg-phone" name="phone" required pattern="0[0-9]{9,10}" inputmode="numeric" autocomplete="tel" placeholder="0901234567"
                                   data-pattern-message="Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.">
                        </div>
                    </div>
                    <div class="form-row">
                        <div class="form-group">
                            <label for="reg-password">Mật khẩu <span class="required">*</span></label>
                            <div class="password-field">
                                <input type="password" id="reg-password" name="password" required minlength="8" autocomplete="new-password" placeholder="Tối thiểu 8 ký tự">
                                <button type="button" class="toggle-password" aria-label="Hiện mật khẩu">Hiện</button>
                            </div>
                            <small>Ít nhất 8 ký tự, có cả chữ và số.</small>
                        </div>
                        <div class="form-group">
                            <label for="reg-confirm">Nhập lại mật khẩu <span class="required">*</span></label>
                            <input type="password" id="reg-confirm" name="confirm" required autocomplete="new-password" placeholder="Nhập lại mật khẩu">
                        </div>
                    </div>
                    <button type="submit" class="btn btn-block">Đăng ký</button>
                    <p class="auth-switch">Đã có tài khoản? <a href="#/dang-nhap">Đăng nhập</a></p>
                </form>`}
            </div>
            <div class="auth-perks" aria-hidden="true">
                <h2>Thành viên Cosmetics Store</h2>
                <ul>
                    <li>🛍️ Đặt hàng nhanh, tự điền thông tin giao hàng</li>
                    <li>📦 Theo dõi mọi đơn hàng ở một nơi</li>
                    <li>💗 Lưu sản phẩm yêu thích</li>
                    <li>🎟️ Dùng mã giảm giá cho thành viên</li>
                </ul>
            </div>
        </div>
    `;
}

/**
 * Trang tài khoản: thông tin cá nhân + lịch sử đơn hàng
 */
export function AccountPage(user, orders, isManagerUser) {
    const badge = s => `<span class="status-badge">${escapeHtml(s || ORDER_STATUS.PENDING)}</span>`;
    return `
        <div class="account-page">
            <aside class="account-card">
                <div class="account-avatar" aria-hidden="true">${escapeHtml(String(user.name || '?').trim().split(/\s+/).pop().charAt(0).toUpperCase())}</div>
                <h1 class="account-name">${escapeHtml(user.name)}</h1>
                <p class="account-role">${isManagerUser ? 'Quản lý cửa hàng' : 'Thành viên'}</p>
                <dl class="account-info">
                    ${user.email ? `<dt>Email</dt><dd>${escapeHtml(user.email)}</dd>` : ''}
                    ${user.phone ? `<dt>Điện thoại</dt><dd>${escapeHtml(user.phone)}</dd>` : ''}
                    ${user.username ? `<dt>Tên tài khoản</dt><dd>${escapeHtml(user.username)}</dd>` : ''}
                </dl>
                ${isManagerUser ? '<a href="#/admin" class="btn btn-block">Vào trang quản lý</a>' : ''}
                <button type="button" class="btn btn-secondary btn-block" id="logout-btn">Đăng xuất</button>
            </aside>
            <section class="account-orders">
                <h2>Đơn hàng của tôi</h2>
                ${orders.length ? `
                <div class="table-wrap">
                    <table class="admin-table">
                        <thead><tr><th>Mã đơn</th><th>Ngày đặt</th><th>Sản phẩm</th><th>Tổng tiền</th><th>Trạng thái</th></tr></thead>
                        <tbody>
                            ${orders.map(o => `
                                <tr>
                                    <td><a class="order-link" href="#/order/${encodeURIComponent(o.id)}">#${escapeHtml(orderCodeOf(o))}</a></td>
                                    <td>${new Date(o.timestamp).toLocaleDateString('vi-VN')}</td>
                                    <td>${(o.items || []).reduce((n, i) => n + i.quantity, 0)} sản phẩm</td>
                                    <td><strong>${formatPrice(o.totalAmount)}</strong></td>
                                    <td>${badge(o.status)}${isPendingOrder(o) ? `
                                        <button type="button" class="link-btn danger cancel-order-btn" data-cancel-order="${escapeHtml(o.id)}" data-code="${escapeHtml(orderCodeOf(o))}">Hủy đơn</button>` : ''}</td>
                                </tr>`).join('')}
                        </tbody>
                    </table>
                </div>` : `
                <div class="cart-empty">
                    <h2>Bạn chưa có đơn hàng nào</h2>
                    <p>Khám phá các sản phẩm đang giảm giá nhé 💄</p>
                    <a href="#/products?sort=discount" class="btn">Xem khuyến mãi</a>
                </div>`}
                ${isManagerUser ? '' : AccountSettings(user)}
            </section>
        </div>
    `;
}

/** Form sửa thông tin cá nhân + đổi mật khẩu (tài khoản Google chưa có mật khẩu thì "Đặt mật khẩu") */
function AccountSettings(user) {
    return `
        <h2 class="account-settings-title">Thông tin tài khoản</h2>
        <div class="account-forms">
            <form id="profile-form" class="account-form">
                <h3>Thông tin cá nhân</h3>
                <div class="form-group">
                    <label for="acc-name">Họ và tên <span class="required">*</span></label>
                    <input type="text" id="acc-name" name="name" required maxlength="80" autocomplete="name" value="${escapeHtml(user.name || '')}">
                </div>
                <div class="form-group">
                    <label for="acc-email">Email</label>
                    <input type="email" id="acc-email" name="email" maxlength="100" autocomplete="email" value="${escapeHtml(user.email || '')}">
                </div>
                <div class="form-group">
                    <label for="acc-phone">Số điện thoại</label>
                    <input type="tel" id="acc-phone" name="phone" pattern="0[0-9]{9,10}" inputmode="numeric" autocomplete="tel" value="${escapeHtml(user.phone || '')}"
                           title="Số điện thoại phải bắt đầu bằng 0 và gồm 10–11 chữ số.">
                    <small>Cần giữ ít nhất email hoặc số điện thoại để đăng nhập.</small>
                </div>
                <button type="submit" class="btn">Lưu thông tin</button>
            </form>
            <form id="password-form" class="account-form">
                <h3>${user.hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</h3>
                ${user.hasPassword ? `
                <div class="form-group">
                    <label for="acc-current">Mật khẩu hiện tại <span class="required">*</span></label>
                    <input type="password" id="acc-current" name="currentPassword" required autocomplete="current-password" placeholder="Nhập mật khẩu đang dùng">
                </div>` : `
                <p class="account-note">Bạn đang đăng nhập bằng Google. Đặt mật khẩu để đăng nhập thêm bằng email hoặc số điện thoại.</p>`}
                <div class="form-group">
                    <label for="acc-new">Mật khẩu mới <span class="required">*</span></label>
                    <div class="password-field">
                        <input type="password" id="acc-new" name="newPassword" required minlength="8" autocomplete="new-password" placeholder="Tối thiểu 8 ký tự">
                        <button type="button" class="toggle-password" aria-label="Hiện mật khẩu">Hiện</button>
                    </div>
                    <small>Ít nhất 8 ký tự, có cả chữ và số.</small>
                </div>
                <div class="form-group">
                    <label for="acc-confirm">Nhập lại mật khẩu mới <span class="required">*</span></label>
                    <input type="password" id="acc-confirm" name="confirm" required autocomplete="new-password" placeholder="Nhập lại mật khẩu mới">
                </div>
                <button type="submit" class="btn">${user.hasPassword ? 'Đổi mật khẩu' : 'Đặt mật khẩu'}</button>
            </form>
        </div>`;
}
