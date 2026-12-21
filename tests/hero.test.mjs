// Kiểm tra chọn sản phẩm cho banner và đo vùng sản phẩm trong ảnh. Chạy: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickHeroProducts, contentBox } from '../src/js/hero.js';

const p = (id, extra = {}) => ({ id, stock: 5, image: `img/${id}.jpg`, price: 100, originalPrice: null, ...extra });

test('banner: theo mã Quản lý chọn trước, bỏ món hết hàng/trùng/sai mã, thiếu thì lấy Nổi bật rồi giảm nhiều', () => {
    const products = [
        p('1'), p('2', { featured: true }), p('3', { stock: 0 }), p('4', { originalPrice: 200 }),
        p('5', { originalPrice: 110 }), p('6', { image: '' }),
    ];
    const ids = pickHeroProducts(products, ['5', '3', '5', 'không-có', ' 1 ']).map(x => x.id);
    assert.deepEqual(ids, ['5', '1', '2', '4']);
    assert.deepEqual(pickHeroProducts(products, [], 2).map(x => x.id), ['2', '4']);
});

test('contentBox: tìm đúng khung sản phẩm trên nền trắng, ảnh trắng trơn trả null', () => {
    const w = 10, h = 10, data = new Uint8ClampedArray(w * h * 4).fill(255);
    assert.equal(contentBox(data, w, h), null);
    for (let y = 2; y <= 7; y++) for (let x = 3; x <= 5; x++) data.set([200, 30, 60, 255], (y * w + x) * 4);
    const box = contentBox(data, w, h);
    assert.ok(Math.abs(box.x0 - 0.29) < 1e-9 && Math.abs(box.x1 - 0.61) < 1e-9);
    assert.ok(Math.abs(box.y0 - 0.19) < 1e-9 && Math.abs(box.y1 - 0.81) < 1e-9);
});
