// Kiểm tra băm mật khẩu và quy tắc mật khẩu. Chạy: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword, passwordError, randomSalt, parseGoogleCredential } from '../src/js/auth.js';

test('băm cùng mật khẩu + muối cho cùng kết quả; khác muối thì khác', async () => {
    const salt = randomSalt();
    assert.equal(salt.length, 32);
    const h1 = await hashPassword('hoa12345', salt);
    assert.equal(h1, await hashPassword('hoa12345', salt));
    assert.notEqual(h1, await hashPassword('hoa12345', randomSalt()));
    assert.match(h1, /^[0-9a-f]{64}$/);
});

test('verifyPassword: đúng mật khẩu mới qua, thiếu dữ liệu thì từ chối', async () => {
    const salt = randomSalt();
    const user = { salt, passwordHash: await hashPassword('matkhau99', salt) };
    assert.equal(await verifyPassword('matkhau99', user), true);
    assert.equal(await verifyPassword('matkhau98', user), false);
    assert.equal(await verifyPassword('matkhau99', null), false);
    assert.equal(await verifyPassword('matkhau99', { salt }), false);
});

test('passwordError: đủ 8 ký tự, có chữ và số', () => {
    assert.match(passwordError('abc12'), /8 ký tự/);
    assert.match(passwordError('abcdefgh'), /chữ và số/);
    assert.match(passwordError('12345678'), /chữ và số/);
    assert.equal(passwordError('hoa12345'), '');
    assert.equal(passwordError('mậtkhẩu9'), '');
});

test('parseGoogleCredential: đọc token hợp lệ, từ chối sai Client ID / hết hạn / email chưa xác minh', () => {
    const CLIENT = 'abc.apps.googleusercontent.com';
    const jwt = claims => ['e30', Buffer.from(JSON.stringify(claims)).toString('base64url'), 'chu-ky'].join('.');
    const good = { iss: 'https://accounts.google.com', aud: CLIENT, exp: 2000, sub: '1234567890', email: 'Lan@Gmail.com', email_verified: true, name: 'Nguyễn Thị Lan' };

    assert.deepEqual(parseGoogleCredential(jwt(good), CLIENT, 1000), { googleId: '1234567890', email: 'lan@gmail.com', name: 'Nguyễn Thị Lan' });
    assert.throws(() => parseGoogleCredential(jwt({ ...good, aud: 'khac' }), CLIENT, 1000), /không dành cho trang này/);
    assert.throws(() => parseGoogleCredential(jwt({ ...good, iss: 'evil.com' }), CLIENT, 1000), /không dành cho trang này/);
    assert.throws(() => parseGoogleCredential(jwt(good), CLIENT, 3000), /hết hạn/);
    assert.throws(() => parseGoogleCredential(jwt({ ...good, email_verified: false }), CLIENT, 1000), /chưa được xác minh/);
    assert.throws(() => parseGoogleCredential('khong-phai-jwt', CLIENT, 1000), /không hợp lệ/);
});
