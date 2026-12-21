/**
 * Sản phẩm trưng bày trên banner trang chủ.
 * Hàm thuần (chọn sản phẩm, đo vùng có sản phẩm trong ảnh) tách riêng để test bằng Node.
 */

const discount = p => (p.originalPrice > p.price ? 1 - p.price / p.originalPrice : 0);

/**
 * Chọn tối đa `max` sản phẩm còn hàng: trước hết theo mã Quản lý chọn (settings.heroProducts, món đầu đứng giữa),
 * thiếu thì lấy thêm sản phẩm "Nổi bật", rồi món giảm giá nhiều nhất.
 */
export function pickHeroProducts(products, ids = [], max = 5) {
    const ok = p => Boolean(p && p.stock > 0 && p.image);
    const byId = new Map(products.map(p => [String(p.id), p]));
    const chosen = [...new Set(ids.map(id => byId.get(String(id).trim())))].filter(ok);
    const rest = products.filter(p => ok(p) && !chosen.includes(p))
        .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)) || discount(b) - discount(a));
    return chosen.concat(rest).slice(0, max);
}

/**
 * Tìm khung chứa sản phẩm trong ảnh nền trắng (pixel RGBA w×h), trả tọa độ 0..1 kèm lề nhỏ; null nếu ảnh trắng trơn.
 */
export function contentBox(data, w, h, threshold = 720) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4;
            if (data[i + 3] > 20 && data[i] + data[i + 1] + data[i + 2] < threshold) {
                if (x < x0) x0 = x;
                if (x > x1) x1 = x;
                if (y < y0) y0 = y;
                if (y > y1) y1 = y;
            }
        }
    }
    if (x1 < 0) return null;
    const pad = 0.01;
    return {
        x0: Math.max(0, x0 / w - pad), y0: Math.max(0, y0 / h - pad),
        x1: Math.min(1, (x1 + 1) / w + pad), y1: Math.min(1, (y1 + 1) / h + pad),
    };
}

/** Đo vùng sản phẩm của một ảnh đã tải; ảnh khác tên miền (không đọc được điểm ảnh) thì lấy cả ảnh. */
function measure(img) {
    try {
        const size = 120;
        const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, size, size);
        return contentBox(ctx.getImageData(0, 0, size, size).data, size, size);
    } catch {
        return null;
    }
}

/**
 * Cắt khoảng trắng quanh sản phẩm và đặt sản phẩm đứng sát đáy ô của nó (chân chạm bục/sàn),
 * giữ đúng tỉ lệ nên hũ kem dẹt hay chai cao đều vừa ô. Ảnh lỗi thì bỏ hẳn ô đó.
 */
export function fitHeroProducts(root) {
    root.querySelectorAll('.hero-product img').forEach(img => {
        const fit = img.closest('.hp-fit');
        const slot = img.closest('.hero-slot');
        const place = () => {
            const box = measure(img) || { x0: 0, y0: 0, x1: 1, y1: 1 };
            const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
            const ratio = (bw * img.naturalWidth) / (bh * img.naturalHeight);
            const slotRatio = slot.offsetWidth / (slot.offsetHeight || 1);
            if (ratio > slotRatio) {
                fit.style.width = '100%';
                fit.style.height = `${(slotRatio / ratio) * 100}%`;
            } else {
                fit.style.height = '100%';
                fit.style.width = `${(ratio / slotRatio) * 100}%`;
            }
            Object.assign(img.style, {
                width: `${100 / bw}%`, height: `${100 / bh}%`,
                left: `${(-box.x0 / bw) * 100}%`, top: `${(-box.y0 / bh) * 100}%`,
            });
            fit.classList.add('is-ready');
        };
        if (img.complete && img.naturalWidth) place();
        else if (img.complete) slot.remove();
        else {
            img.addEventListener('load', place, { once: true });
            img.addEventListener('error', () => slot.remove(), { once: true });
        }
    });
}
