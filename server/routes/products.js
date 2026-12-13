/**
 * API sản phẩm & đánh giá
 *   GET    /api/products, /api/products/:id   - công khai
 *   POST   /api/products                      - thêm (Quản lý)
 *   PATCH  /api/products/:id                  - sửa, cập nhật tồn kho (Quản lý)
 *   DELETE /api/products/:id                  - xóa (Quản lý)
 *   GET    /api/reviews?productId=            - công khai
 *   POST   /api/reviews                       - gửi đánh giá (khách; đã đăng nhập thì gắn tài khoản; Quản lý không gửi)
 *   GET    /api/wishlist                      - id các sản phẩm yêu thích của tài khoản đang đăng nhập
 *   PUT    /api/wishlist/:productId           - thêm vào yêu thích
 *   DELETE /api/wishlist/:productId           - bỏ khỏi yêu thích
 */
import { Router } from 'express';
import { fromRow, insert, update } from '../db.js';
import { ROLES, requireUser, requireManager, httpError } from '../auth.js';

const isInt = (value, min = 0) => Number.isInteger(Number(value)) && Number(value) >= min && value !== '' && value !== null;

/** Kiểm tra dữ liệu sản phẩm; partial = true khi sửa (chỉ kiểm các trường được gửi) */
export function productError(data, partial = false) {
    const has = key => !partial || key in data;
    for (const key of ['name', 'brand', 'category', 'image']) {
        if (has(key) && !String(data[key] ?? '').trim()) return 'Vui lòng điền tên, thương hiệu, danh mục và ảnh sản phẩm.';
    }
    if (has('price') && !isInt(data.price)) return 'Giá bán phải là số nguyên không âm.';
    if (has('stock') && !isInt(data.stock)) return 'Tồn kho phải là số nguyên không âm.';
    if ('soldCount' in data && !isInt(data.soldCount)) return 'Lượt bán phải là số nguyên không âm.';
    if (data.originalPrice != null && data.originalPrice !== '' && !isInt(data.originalPrice)) return 'Giá gốc phải là số nguyên không âm.';
    return '';
}

export function productRoutes({ db }) {
    const router = Router();
    const getProduct = async id => {
        const [rows] = await db.query('SELECT * FROM products WHERE id = ?', [id]);
        return rows[0] ? fromRow('products', rows[0]) : null;
    };

    router.get('/', async (req, res) => {
        const [rows] = await db.query('SELECT * FROM products ORDER BY id');
        res.json(rows.map(row => fromRow('products', row)));
    });

    router.get('/:id', async (req, res) => {
        const product = await getProduct(req.params.id);
        if (!product) throw httpError(404, 'Không tìm thấy sản phẩm.');
        res.json(product);
    });

    router.post('/', requireManager, async (req, res) => {
        const error = productError(req.body);
        if (error) throw httpError(400, error);
        const id = await insert(db, 'products', { soldCount: 0, ...req.body });
        res.status(201).json(await getProduct(id));
    });

    router.patch('/:id', requireManager, async (req, res) => {
        const error = productError(req.body, true);
        if (error) throw httpError(400, error);
        if (!(await getProduct(req.params.id))) throw httpError(404, 'Không tìm thấy sản phẩm.');
        await update(db, 'products', req.params.id, req.body);
        res.json(await getProduct(req.params.id));
    });

    router.delete('/:id', requireManager, async (req, res) => {
        const product = await getProduct(req.params.id);
        if (!product) throw httpError(404, 'Không tìm thấy sản phẩm.');
        // Đánh giá bị xóa theo (ON DELETE CASCADE); đơn cũ giữ tên + giá, productId thành NULL
        await db.query('DELETE FROM products WHERE id = ?', [req.params.id]);
        res.json(product);
    });
    return router;
}

export function reviewRoutes({ db }) {
    const router = Router();

    router.get('/', async (req, res) => {
        const [rows] = req.query.productId
            ? await db.query('SELECT * FROM reviews WHERE productId = ? ORDER BY timestamp DESC', [req.query.productId])
            : await db.query('SELECT * FROM reviews ORDER BY timestamp DESC');
        res.json(rows.map(row => fromRow('reviews', row)));
    });

    router.post('/', async (req, res) => {
        if (req.user?.role === ROLES.MANAGER) throw httpError(403, 'Tài khoản Quản lý không gửi đánh giá sản phẩm.');
        const author = String(req.body.author || '').trim();
        const comment = String(req.body.comment || '').trim();
        const rating = Number(req.body.rating);
        if (!author || author.length > 80) throw httpError(400, 'Vui lòng nhập tên (tối đa 80 ký tự).');
        if (!comment || comment.length > 1000) throw httpError(400, 'Vui lòng nhập nhận xét (tối đa 1000 ký tự).');
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw httpError(400, 'Số sao phải từ 1 đến 5.');
        const [products] = await db.query('SELECT id FROM products WHERE id = ?', [req.body.productId]);
        if (!products[0]) throw httpError(404, 'Không tìm thấy sản phẩm.');

        const id = await insert(db, 'reviews', {
            productId: products[0].id, userId: req.user?.id ?? null, author, rating, comment, timestamp: new Date(),
        });
        const [rows] = await db.query('SELECT * FROM reviews WHERE id = ?', [id]);
        res.status(201).json(fromRow('reviews', rows[0]));
    });
    return router;
}

export function wishlistRoutes({ db }) {
    const router = Router();
    router.use(requireUser);
    const listIds = async userId =>
        (await db.query('SELECT productId FROM wishlists WHERE userId = ? ORDER BY createdAt', [userId]))[0].map(r => String(r.productId));

    router.get('/', async (req, res) => res.json(await listIds(req.user.id)));

    router.put('/:productId', async (req, res) => {
        const [products] = await db.query('SELECT id FROM products WHERE id = ?', [req.params.productId]);
        if (!products[0]) throw httpError(404, 'Không tìm thấy sản phẩm.');
        await db.query('INSERT IGNORE INTO wishlists (userId, productId) VALUES (?, ?)', [req.user.id, products[0].id]);
        res.json(await listIds(req.user.id));
    });

    router.delete('/:productId', async (req, res) => {
        await db.query('DELETE FROM wishlists WHERE userId = ? AND productId = ?', [req.user.id, req.params.productId]);
        res.json(await listIds(req.user.id));
    });
    return router;
}
