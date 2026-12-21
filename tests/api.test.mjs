// Kiểm tra RESTful API + MySQL trên CSDL riêng "mypham_test" (tạo lại mỗi lần chạy). Chạy: npm test
// Cần MySQL đang chạy (XAMPP → Start MySQL); không kết nối được thì bỏ qua nhóm kiểm tra này.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import mysql from 'mysql2/promise';
import { initDatabase } from '../server/init-db.js';
import { createPool } from '../server/db.js';
import { createApp } from '../server/app.js';
import { hashPassword, randomSalt, verifyGoogleCredential } from '../server/auth.js';

const DB_NAME = 'mypham_test';
let db, server, base, mysqlReady = true;

before(async () => {
    try {
        await initDatabase({ database: DB_NAME, reset: true });
    } catch (error) {
        mysqlReady = false;
        console.log(`# Bỏ qua kiểm tra API: không kết nối được MySQL (${error.code || error.message})`);
        return;
    }
    db = createPool(DB_NAME);
    const salt = randomSalt();
    await db.query('INSERT INTO users SET ?', [{ id: 'm1', username: 'admin', name: 'Quản lý Test', role: 'manager', salt, passwordHash: await hashPassword('quanly123', salt) }]);
    // Google giả lập: credential "google:<sub>:<email>"
    const verifyGoogle = async credential => {
        const [, googleId, email] = String(credential).split(':');
        if (!email) throw Object.assign(new Error('Phản hồi đăng nhập Google không hợp lệ.'), { status: 401 });
        return { googleId, email, name: 'Khách Google' };
    };
    server = createApp({ db, jwtSecret: 'test-secret', googleClientId: 'cid', verifyGoogle }).listen(0);
    await new Promise(resolve => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
    server?.close();
    await db?.end();
});

/** Gọi API, trả về { status, body } */
async function call(method, path, body, token) {
    const response = await fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
}
const it = (name, fn) => test(name, async t => (mysqlReady ? fn(t) : t.skip('MySQL chưa chạy')));

const login = async (identifier, password) => (await call('POST', '/auth/login', { identifier, password })).body.token;
const orderBody = (extra = {}) => ({
    code: 'K7M2QXAB',
    customerInfo: { name: 'Nguyễn Thị Lan', phone: '0901 234 567', email: '', address: 'Ấp Bình An, Xã A, Tỉnh B', note: '' },
    items: [{ id: '2', name: 'Kem', quantity: 2 }],
    paymentMethod: 'cod',
    ...extra,
});

it('sản phẩm: xem công khai, id dạng chuỗi, kiểu dữ liệu đúng', async () => {
    const { status, body } = await call('GET', '/products');
    assert.equal(status, 200);
    assert.equal(body.length, 100);
    assert.equal(typeof body[0].id, 'string');
    assert.equal(typeof body[0].featured, 'boolean');
    assert.equal((await call('GET', '/products/2')).body.id, '2');
    assert.equal((await call('GET', '/products/99999')).status, 404);
});

it('đăng ký, đăng nhập, /auth/me; không lộ mật khẩu; chặn trùng email/SĐT', async () => {
    const reg = await call('POST', '/auth/register', { name: 'Lan', email: 'Lan@Gmail.com', phone: '0901234567', password: 'hoa12345' });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.user.email, 'lan@gmail.com');
    assert.equal(reg.body.user.role, 'customer');
    assert.ok(!('passwordHash' in reg.body.user) && !('salt' in reg.body.user));

    assert.equal((await call('POST', '/auth/register', { name: 'X', email: 'lan@gmail.com', phone: '0911111111', password: 'hoa12345' })).status, 409);
    assert.equal((await call('POST', '/auth/register', { name: 'X', email: 'x@gmail.com', phone: '0901234567', password: 'hoa12345' })).status, 409);
    assert.equal((await call('POST', '/auth/register', { name: 'X', email: 'y@gmail.com', phone: '0922222222', password: 'abcdefgh' })).status, 400);

    // đăng nhập bằng email / SĐT (có dấu cách) / tên tài khoản
    assert.ok(await login('LAN@gmail.com', 'hoa12345'));
    assert.ok(await login('0901 234 567', 'hoa12345'));
    assert.ok(await login('admin', 'quanly123'));
    const wrong = await call('POST', '/auth/login', { identifier: 'lan@gmail.com', password: 'sai12345' });
    assert.equal(wrong.status, 401);
    assert.match(wrong.body.error, /Sai tài khoản hoặc mật khẩu/);

    const me = await call('GET', '/auth/me', undefined, reg.body.token);
    assert.equal(me.body.name, 'Lan');
    assert.equal((await call('GET', '/auth/me')).status, 401);
    assert.equal((await call('GET', '/auth/me', undefined, 'token-gia')).status, 401);
});

it('phân quyền: khách không xem tài khoản, không sửa sản phẩm/mã giảm giá/nội dung trang', async () => {
    const customer = await login('lan@gmail.com', 'hoa12345');
    assert.equal((await call('GET', '/users')).status, 401);
    assert.equal((await call('GET', '/users', undefined, customer)).status, 403);
    assert.equal((await call('PATCH', '/products/2', { price: 1 }, customer)).status, 403);
    assert.equal((await call('POST', '/products', { name: 'X' })).status, 401);
    assert.equal((await call('DELETE', '/products/2', undefined, customer)).status, 403);
    assert.equal((await call('GET', '/coupons', undefined, customer)).status, 403);
    assert.equal((await call('PATCH', '/settings', { announcement: 'hack' }, customer)).status, 403);
    // token hỏng không chặn trang công khai
    assert.equal((await call('GET', '/products/2', undefined, 'token-hong')).status, 200);
});

it('Quản lý: danh sách tài khoản không có mã băm; cấp/gỡ quyền; không tự gỡ quyền mình', async () => {
    const manager = await login('admin', 'quanly123');
    const users = (await call('GET', '/users', undefined, manager)).body;
    assert.ok(users.length >= 2 && users.every(u => !('passwordHash' in u) && !('salt' in u)));
    const lan = users.find(u => u.email === 'lan@gmail.com');
    assert.equal((await call('PATCH', `/users/${lan.id}`, { role: 'manager' }, manager)).body.role, 'manager');
    assert.equal((await call('PATCH', `/users/${lan.id}`, { role: 'customer' }, manager)).body.role, 'customer');
    assert.equal((await call('PATCH', '/users/m1', { role: 'customer' }, manager)).status, 400);
    assert.equal((await call('PATCH', `/users/${lan.id}`, { role: 'admin' }, manager)).status, 400);
    // quyền bị gỡ có hiệu lực ngay dù token cũ vẫn còn hạn
    await call('PATCH', `/users/${lan.id}`, { role: 'manager' }, manager);
    const lanToken = await login('lan@gmail.com', 'hoa12345');
    assert.equal((await call('GET', '/users', undefined, lanToken)).status, 200);
    await call('PATCH', `/users/${lan.id}`, { role: 'customer' }, manager);
    assert.equal((await call('GET', '/users', undefined, lanToken)).status, 403);
});

it('Quản lý: thêm / sửa / xóa sản phẩm, kiểm tra dữ liệu', async () => {
    const manager = await login('admin', 'quanly123');
    const bad = await call('POST', '/products', { name: 'Son', brand: 'X', category: 'son-moi', image: 'a.jpg', price: -5, stock: 1 }, manager);
    assert.equal(bad.status, 400);
    const created = await call('POST', '/products', { name: 'Son thử', brand: 'X', category: 'son-moi', image: 'a.jpg', price: 150000, stock: 5, featured: true, originalPrice: null }, manager);
    assert.equal(created.status, 201);
    assert.equal(created.body.id, '101'); // tự tăng sau 100 sản phẩm mẫu
    assert.equal(created.body.soldCount, 0);
    assert.equal((await call('PATCH', `/products/${created.body.id}`, { stock: 9, hacked: 1 }, manager)).body.stock, 9);
    assert.equal((await call('DELETE', `/products/${created.body.id}`, undefined, manager)).status, 200);
    assert.equal((await call('GET', `/products/${created.body.id}`)).status, 404);
});

it('đặt hàng: server tự tính tiền theo giá CSDL, kiểm tồn kho, mã giảm giá, giá đổi', async () => {
    const { price, stock } = (await call('GET', '/products/2')).body;
    const guest = await call('POST', '/orders', orderBody({ totalAmount: price * 2 + 30000, subtotal: 1, discount: 999999 }));
    assert.equal(guest.status, 201);
    assert.equal(guest.body.subtotal, price * 2);           // bỏ qua số tiền giả gửi lên
    assert.equal(guest.body.discount, 0);
    assert.equal(guest.body.status, 'Chờ duyệt');
    assert.equal(guest.body.stockApplied, false);
    assert.equal(guest.body.userId, null);
    assert.equal(guest.body.customerInfo.phone, '0901234567');
    assert.equal(guest.body.items[0].id, '2');
    assert.equal((await call('GET', '/products/2')).body.stock, stock); // đặt hàng chưa trừ kho, Quản lý duyệt mới trừ

    assert.equal((await call('POST', '/orders', orderBody({ code: 'K7M2QXAB' }))).status, 409);              // trùng mã đơn
    assert.equal((await call('POST', '/orders', orderBody({ code: 'P9X3ABCD', totalAmount: 1 }))).status, 409); // giá đổi
    const tooMany = await call('POST', '/orders', orderBody({ code: 'P9X3ABCE', items: [{ id: '2', quantity: 999 }] }));
    assert.equal(tooMany.status, 409);
    assert.match(tooMany.body.error, /chỉ còn/);
    assert.equal((await call('POST', '/orders', orderBody({ code: 'P9X3ABCF', items: [{ id: '99999', quantity: 1 }] }))).status, 409);
    assert.equal((await call('POST', '/orders', orderBody({ code: 'P9X3ABCG', customerInfo: { name: 'A', phone: '123', address: 'abc' } }))).status, 400);

    // mã WELCOME10: giảm 10% tối đa 50.000; mã sai bị từ chối
    const withCoupon = await call('POST', '/orders', orderBody({ code: 'P9X3ABCH', couponCode: 'welcome10' }));
    assert.equal(withCoupon.body.discount, Math.min(50000, Math.round(price * 2 * 0.1)));
    assert.equal(withCoupon.body.couponCode, 'WELCOME10');
    assert.equal((await call('POST', '/orders', orderBody({ code: 'P9X3ABCJ', couponCode: 'KHONGCO' }))).status, 409);
});

it('đơn hàng: tra cứu cần đúng SĐT; khách chỉ thấy đơn của mình; chỉ Quản lý duyệt đơn', async () => {
    const lan = await login('lan@gmail.com', 'hoa12345');
    const mine = await call('POST', '/orders', orderBody({ code: 'L4N0RDER' }), lan);
    assert.equal(mine.body.userId, (await call('GET', '/auth/me', undefined, lan)).body.id);

    assert.equal((await call('GET', '/orders/lookup?code=l4n0rder&phone=0901234567')).body.id, mine.body.id);
    assert.equal((await call('GET', '/orders/lookup?code=L4N0RDER&phone=0999999999')).status, 404);
    assert.equal((await call('GET', '/orders')).status, 401);
    const myOrders = (await call('GET', '/orders', undefined, lan)).body;
    assert.deepEqual(myOrders.map(o => o.id), [mine.body.id]);
    const manager = await login('admin', 'quanly123');
    assert.ok((await call('GET', '/orders', undefined, manager)).body.length >= 3);
    // Quản lý chỉ quản lý, không đặt hàng / viết đánh giá
    assert.equal((await call('POST', '/orders', orderBody({ code: 'M4NAGERX' }), manager)).status, 403);
    assert.equal((await call('POST', '/reviews', { productId: '2', author: 'QL', rating: 5, comment: 'x' }, manager)).status, 403);

    // khách chỉ được đánh dấu đã gửi email; không tự duyệt đơn
    assert.equal((await call('PATCH', `/orders/${mine.body.id}`, { emailSent: true })).body.emailSent, true);
    assert.equal((await call('PATCH', `/orders/${mine.body.id}`, { status: 'Đã giao' })).status, 401);
    assert.equal((await call('PATCH', `/orders/${mine.body.id}`, { status: 'Đã giao' }, lan)).status, 403);
    assert.equal((await call('POST', `/orders/${mine.body.id}/approve`, undefined, lan)).status, 403);
    // Quản lý cũng không đổi trạng thái / tiền bằng PATCH (phải qua duyệt / hủy / đã giao)
    assert.equal((await call('PATCH', `/orders/${mine.body.id}`, { status: 'Đã giao' }, manager)).status, 400);
    assert.equal((await call('PATCH', `/orders/${mine.body.id}`, { totalAmount: 1 }, manager)).status, 400);
});

it('duyệt / hủy / đã giao: trừ kho đúng 1 lần, hoàn kho, chặn thao tác trùng', async () => {
    const manager = await login('admin', 'quanly123');
    const product = async () => (await call('GET', '/products/5')).body;
    const place = async code => (await call('POST', '/orders', orderBody({ code, items: [{ id: '5', quantity: 3 }] }))).body;
    const start = await product();

    const order = await place('A1PPROVE');
    const approved = await call('POST', `/orders/${order.id}/approve`, undefined, manager);
    assert.equal(approved.body.status, 'Đang giao hàng');
    assert.equal(approved.body.stockApplied, true);
    assert.ok(approved.body.approvedAt);
    assert.equal((await product()).stock, start.stock - 3);
    assert.equal((await product()).soldCount, start.soldCount + 3);
    // bấm duyệt lần 2 / hủy đơn đang giao → bị chặn, kho không đổi
    assert.equal((await call('POST', `/orders/${order.id}/approve`, undefined, manager)).status, 409);
    assert.equal((await call('POST', `/orders/${order.id}/cancel`, undefined, manager)).status, 409);
    assert.equal((await product()).stock, start.stock - 3);
    const delivered = await call('POST', `/orders/${order.id}/deliver`, undefined, manager);
    assert.equal(delivered.body.status, 'Đã giao');
    assert.equal(delivered.body.paymentStatus, 'Đã thanh toán');

    // 2 Quản lý bấm duyệt cùng lúc → chỉ 1 lần thành công, kho trừ đúng 1 lần
    const twice = await place('A2PPROVE');
    const results = await Promise.all([1, 2].map(() => call('POST', `/orders/${twice.id}/approve`, undefined, manager)));
    assert.deepEqual(results.map(r => r.status).sort(), [200, 409]);
    assert.equal((await product()).stock, start.stock - 6);

    // từ chối đơn chưa trừ kho → kho giữ nguyên
    const rejected = await place('C1ANCELX');
    assert.equal((await call('POST', `/orders/${rejected.id}/cancel`, undefined, manager)).body.status, 'Đã hủy');
    assert.equal((await product()).stock, start.stock - 6);

    // kho bị giảm sau khi đặt → duyệt báo hết hàng, không trừ gì (giao dịch hoàn tác)
    const late = await place('L1ATESTK');
    await call('PATCH', '/products/5', { stock: 2 }, manager);
    const fail = await call('POST', `/orders/${late.id}/approve`, undefined, manager);
    assert.equal(fail.status, 409);
    assert.match(fail.body.error, /chỉ còn 2/);
    assert.equal((await product()).stock, 2);
    assert.equal((await call('GET', `/orders/${late.id}`)).body.status, 'Chờ duyệt');
});

it('đăng nhập sai 5 lần → tạm khóa tài khoản đó (cả khi nhập đúng), tài khoản khác không ảnh hưởng', async () => {
    await call('POST', '/auth/register', { name: 'Khóa', email: 'khoa@gmail.com', phone: '0933333333', password: 'dung12345' });
    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/auth/login', { identifier: 'khoa@gmail.com', password: 'sai12345' })).status, 401);
    const locked = await call('POST', '/auth/login', { identifier: 'khoa@gmail.com', password: 'dung12345' });
    assert.equal(locked.status, 429);
    assert.match(locked.body.error, /quá nhiều lần/);
    assert.ok(await login('admin', 'quanly123'));
});

it('mã giảm giá & nội dung trang', async () => {
    const manager = await login('admin', 'quanly123');
    assert.equal((await call('GET', '/coupons/check?code=freeship')).body.type, 'freeship');
    assert.equal((await call('GET', '/coupons/check?code=khongco')).status, 404);
    const created = await call('POST', '/coupons', { code: 'tet2027', type: 'percent', value: 20, minOrder: 0, active: true }, manager);
    assert.equal(created.body.code, 'TET2027');
    assert.equal((await call('POST', '/coupons', { code: 'TET2027', type: 'fixed', value: 1 }, manager)).status, 409);
    assert.equal((await call('POST', '/coupons', { code: 'X1', type: 'percent', value: 150 }, manager)).status, 400);
    assert.equal((await call('PATCH', `/coupons/${created.body.id}`, { active: false }, manager)).body.active, false);
    assert.equal((await call('DELETE', `/coupons/${created.body.id}`, undefined, manager)).status, 200);

    const saved = await call('PATCH', '/settings', { announcement: 'Sale 12.12', shippingFee: '25000', heroRotating: ['a', 'b'], la: 'bỏ qua' }, manager);
    assert.equal(saved.body.announcement, 'Sale 12.12');
    assert.equal(saved.body.shippingFee, 25000);
    assert.deepEqual(saved.body.heroRotating, ['a', 'b']);
    assert.ok(!('la' in saved.body));
    assert.equal((await call('GET', '/settings')).body.shippingFee, 25000);
});

it('đánh giá: gửi công khai, gắn tài khoản nếu đã đăng nhập, kiểm tra số sao', async () => {
    const lan = await login('lan@gmail.com', 'hoa12345');
    const review = await call('POST', '/reviews', { productId: '2', author: 'Lan', rating: 5, comment: 'Dưỡng ẩm tốt' }, lan);
    assert.equal(review.status, 201);
    assert.equal(review.body.productId, '2');
    assert.ok(review.body.userId);
    assert.equal((await call('POST', '/reviews', { productId: '2', author: 'A', rating: 6, comment: 'x' })).status, 400);
    assert.equal((await call('GET', '/reviews?productId=2')).body.length, 1);
});

it('đăng nhập Google: tạo tài khoản mới, liên kết email có sẵn, chặn Google khác', async () => {
    const fresh = await call('POST', '/auth/google', { credential: 'google:g-1:mai@gmail.com' });
    assert.equal(fresh.status, 201);
    assert.equal(fresh.body.user.hasGoogle, true);
    const again = await call('POST', '/auth/google', { credential: 'google:g-1:mai@gmail.com' });
    assert.equal(again.status, 200);
    assert.equal(again.body.user.id, fresh.body.user.id);
    // tài khoản Google không có mật khẩu → hướng dẫn bấm nút Google
    assert.match((await call('POST', '/auth/login', { identifier: 'mai@gmail.com', password: 'abc12345' })).body.error, /Google/);
    // email đã đăng ký bằng mật khẩu → liên kết, vẫn đăng nhập mật khẩu được
    const linked = await call('POST', '/auth/google', { credential: 'google:g-2:lan@gmail.com' });
    assert.equal(linked.body.user.email, 'lan@gmail.com');
    assert.ok(await login('lan@gmail.com', 'hoa12345'));
    assert.equal((await call('POST', '/auth/google', { credential: 'google:g-3:lan@gmail.com' })).status, 409);
    assert.equal((await call('POST', '/auth/google', { credential: 'rac' })).status, 401);
});

it('tài khoản: tự sửa thông tin, chặn trùng; đổi mật khẩu cần mật khẩu cũ; Google đặt mật khẩu mới', async () => {
    const reg = (await call('POST', '/auth/register', { name: 'Thu', email: 'thu@gmail.com', phone: '0955555555', password: 'mai12345' })).body;
    const token = reg.token;
    assert.equal(reg.user.hasPassword, true);
    assert.equal((await call('PATCH', '/auth/me', { name: 'Mai' })).status, 401);

    const edited = await call('PATCH', '/auth/me', { name: 'Trần Mai', email: 'Mai.Tran@Gmail.com', phone: '+84 944 444 444' }, token);
    assert.equal(edited.status, 200);
    assert.deepEqual([edited.body.name, edited.body.email, edited.body.phone], ['Trần Mai', 'mai.tran@gmail.com', '0944444444']);
    assert.ok(!('passwordHash' in edited.body));
    assert.equal((await call('PATCH', '/auth/me', { email: 'lan@gmail.com' }, token)).status, 409);
    assert.equal((await call('PATCH', '/auth/me', { phone: '123' }, token)).status, 400);
    assert.equal((await call('PATCH', '/auth/me', { email: '', phone: '' }, token)).status, 400);

    const wrong = await call('PATCH', '/auth/me', { currentPassword: 'sai12345', newPassword: 'moi12345' }, token);
    assert.equal(wrong.status, 400); // không phải 401, để trình duyệt không tự đăng xuất
    assert.equal((await call('PATCH', '/auth/me', { currentPassword: 'mai12345', newPassword: 'ngan' }, token)).status, 400);
    assert.equal((await call('PATCH', '/auth/me', { currentPassword: 'mai12345', newPassword: 'moi12345' }, token)).status, 200);
    assert.equal(await login('0944444444', 'mai12345'), undefined);
    assert.ok(await login('0944444444', 'moi12345'));

    // tài khoản tạo bằng Google chưa có mật khẩu → đặt mới không cần mật khẩu cũ, sau đó đăng nhập bằng email được
    const google = (await call('POST', '/auth/google', { credential: 'google:g-mai:mai.g@gmail.com' })).body;
    assert.equal(google.user.hasPassword, false);
    assert.equal((await call('PATCH', '/auth/me', { newPassword: 'gmai1234' }, google.token)).body.hasPassword, true);
    assert.ok(await login('mai.g@gmail.com', 'gmai1234'));
});

it('đơn cũ: trạng thái "Chờ chuyển khoản" trả về là Chờ duyệt, tạm tính tính lại từ món; vẫn duyệt được', async () => {
    const manager = await login('admin', 'quanly123');
    const order = (await call('POST', '/orders', orderBody({ code: 'OLDSTAT1' }))).body;
    await db.query("UPDATE orders SET status = 'Chờ chuyển khoản', subtotal = 0, stockApplied = NULL WHERE id = ?", [order.id]);
    const old = (await call('GET', `/orders/${order.id}`, undefined, manager)).body;
    assert.equal(old.status, 'Chờ duyệt');
    assert.equal(old.subtotal, order.subtotal);
    assert.equal((await call('POST', `/orders/${order.id}/approve`, undefined, manager)).body.status, 'Đang giao hàng');
});

it('khách tự hủy đơn của mình khi còn chờ duyệt; không hủy đơn người khác / đơn đã duyệt', async () => {
    const lan = await login('lan@gmail.com', 'hoa12345');
    const mai = await login('0944444444', 'moi12345');
    const manager = await login('admin', 'quanly123');
    const order = (await call('POST', '/orders', orderBody({ code: 'H1UYDONX', items: [{ id: '6', quantity: 1 }] }), lan)).body;
    const guest = (await call('POST', '/orders', orderBody({ code: 'H2UYDONX', items: [{ id: '6', quantity: 1 }] }))).body;

    assert.equal((await call('POST', `/orders/${order.id}/cancel`)).status, 401);
    assert.equal((await call('POST', `/orders/${order.id}/cancel`, undefined, mai)).status, 403);
    assert.equal((await call('POST', `/orders/${guest.id}/cancel`, undefined, lan)).status, 403);
    const cancelled = await call('POST', `/orders/${order.id}/cancel`, undefined, lan);
    assert.equal(cancelled.body.status, 'Đã hủy');
    assert.equal((await call('POST', `/orders/${order.id}/cancel`, undefined, lan)).status, 409);

    const shipped = (await call('POST', '/orders', orderBody({ code: 'H3UYDONX', items: [{ id: '6', quantity: 1 }] }), lan)).body;
    await call('POST', `/orders/${shipped.id}/approve`, undefined, manager);
    assert.equal((await call('POST', `/orders/${shipped.id}/cancel`, undefined, lan)).status, 409);
});

it('yêu thích: lưu theo tài khoản trong CSDL, không trùng, sản phẩm phải tồn tại', async () => {
    const lan = await login('lan@gmail.com', 'hoa12345');
    const mai = await login('0944444444', 'moi12345');
    assert.equal((await call('GET', '/wishlist')).status, 401);
    assert.deepEqual((await call('GET', '/wishlist', undefined, lan)).body, []);
    await call('PUT', '/wishlist/3', undefined, lan);
    await call('PUT', '/wishlist/3', undefined, lan);
    assert.deepEqual((await call('PUT', '/wishlist/7', undefined, lan)).body, ['3', '7']);
    assert.equal((await call('PUT', '/wishlist/99999', undefined, lan)).status, 404);
    assert.deepEqual((await call('GET', '/wishlist', undefined, mai)).body, []);
    assert.deepEqual((await call('DELETE', '/wishlist/3', undefined, lan)).body, ['7']);
});

test('MySQL chưa bật → server vẫn chạy, API báo 503 hướng dẫn bật MySQL trong XAMPP', async () => {
    const deadDb = mysql.createPool({ host: '127.0.0.1', port: 1, user: 'root', connectTimeout: 2000 }); // cổng không có MySQL
    const app = createApp({ db: deadDb, jwtSecret: 'x' }).listen(0);
    await new Promise(resolve => app.once('listening', resolve));
    try {
        const response = await fetch(`http://127.0.0.1:${app.address().port}/api/products`);
        assert.equal(response.status, 503);
        assert.match((await response.json()).error, /XAMPP/);
        assert.equal((await fetch(`http://127.0.0.1:${app.address().port}/`)).status, 200); // trang web vẫn mở được
    } finally {
        app.close();
        await deadDb.end();
    }
});

test('verifyGoogleCredential: kiểm Client ID, nơi cấp, hạn, email đã xác minh', async () => {
    const reply = claims => async () => ({ ok: true, json: async () => claims });
    const good = { aud: 'cid', iss: 'https://accounts.google.com', exp: String(Math.floor(Date.now() / 1000) + 600), sub: '42', email: 'A@Gmail.com', email_verified: 'true', name: 'An' };
    assert.deepEqual(await verifyGoogleCredential('t', 'cid', reply(good)), { googleId: '42', email: 'a@gmail.com', name: 'An' });
    await assert.rejects(verifyGoogleCredential('t', 'cid', reply({ ...good, aud: 'khac' })), /không dành cho trang này/);
    await assert.rejects(verifyGoogleCredential('t', 'cid', reply({ ...good, exp: '1' })), /hết hạn/);
    await assert.rejects(verifyGoogleCredential('t', 'cid', reply({ ...good, email_verified: 'false' })), /chưa được xác minh/);
    await assert.rejects(verifyGoogleCredential('t', 'cid', async () => ({ ok: false })), /không hợp lệ/);
    await assert.rejects(verifyGoogleCredential('t', '', reply(good)), /chưa cấu hình/);
});
