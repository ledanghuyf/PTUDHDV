// Kiểm tra băm mật khẩu (server), token và quy tắc mật khẩu. Chạy: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { hashPassword, verifyPassword, randomSalt, createTokenService } from '../server/auth.js';
import { passwordError } from '../src/js/auth.js';

test('băm cùng mật khẩu + muối cho cùng kết quả; khác muối thì khác', async () => {
    const salt = randomSalt();
    assert.equal(salt.length, 32);
    const h1 = await hashPassword('hoa12345', salt);
    assert.equal(h1, await hashPassword('hoa12345', salt));
    assert.notEqual(h1, await hashPassword('hoa12345', randomSalt()));
    assert.match(h1, /^[0-9a-f]{64}$/);
});

test('mật khẩu băm kiểu cũ (WebCrypto ở trình duyệt) vẫn đăng nhập được với server', async () => {
    const salt = randomSalt();
    const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('matkhau99'), 'PBKDF2', false, ['deriveBits']);
    const bits = await webcrypto.subtle.deriveBits(
        { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 100000 }, key, 256);
    const browserHash = Buffer.from(bits).toString('hex');
    assert.equal(await verifyPassword('matkhau99', { salt, passwordHash: browserHash }), true);
});

test('verifyPassword: đúng mật khẩu mới qua, thiếu dữ liệu thì từ chối', async () => {
    const salt = randomSalt();
    const user = { salt, passwordHash: await hashPassword('matkhau99', salt) };
    assert.equal(await verifyPassword('matkhau99', user), true);
    assert.equal(await verifyPassword('matkhau98', user), false);
    assert.equal(await verifyPassword('matkhau99', null), false);
    assert.equal(await verifyPassword('matkhau99', { salt }), false);
});

test('token: ký và đọc lại được; sai khóa thì bị từ chối', () => {
    const tokens = createTokenService('khoa-a');
    const token = tokens.sign({ id: 'u1', role: 'manager' });
    assert.equal(tokens.verify(token).sub, 'u1');
    assert.throws(() => createTokenService('khoa-b').verify(token));
});

test('passwordError: đủ 8 ký tự, có chữ và số', () => {
    assert.match(passwordError('abc12'), /8 ký tự/);
    assert.match(passwordError('abcdefgh'), /chữ và số/);
    assert.match(passwordError('12345678'), /chữ và số/);
    assert.equal(passwordError('hoa12345'), '');
    assert.equal(passwordError('mậtkhẩu9'), '');
});
