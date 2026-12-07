// Tự kiểm tra Code.gs bằng Node (giả lập các dịch vụ của Google). Chạy: node setup/email-script/check.cjs
const fs = require('fs');
const vm = require('vm');
const assert = require('assert');

const sent = [];
const store = {};
const props = {};
const fetched = [];
let geminiReply = { status: 200, text: '' };
const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] ?? null }) },
    UrlFetchApp: { fetch: (url, opt) => { fetched.push({ url, opt }); return { getResponseCode: () => geminiReply.status, getContentText: () => geminiReply.text }; } },
    MailApp: { sendEmail: o => sent.push(o), getRemainingDailyQuota: () => 100 },
    CacheService: { getScriptCache: () => ({ get: k => store[k] ?? null, put: (k, v) => { store[k] = v; } }) },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'shop@gmail.com' }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ setMimeType: () => JSON.parse(s) }) },
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/Code.gs', 'utf8'), ctx);

const post = body => ctx.doPost({ postData: { contents: JSON.stringify(body) } });
const order = {
    to_email: 'khach@gmail.com', to_name: '<b>Lan</b>', shop_name: 'Cosmetics Store', order_id: 'abc', order_date: '17/11/2026',
    items: [{ name: 'Son <script>', quantity: 2, total: '318.000 ₫' }], order_total: '318.000 ₫',
    payment_method: 'COD', payment_instructions: '', shipping_address: 'HCM', phone: '0901234567',
};

// gửi thành công, có BCC về cửa hàng, nội dung đã escape
assert.deepStrictEqual(post(order), { ok: true });
assert.strictEqual(sent[0].to, 'khach@gmail.com');
assert.strictEqual(sent[0].bcc, 'shop@gmail.com');
assert.ok(sent[0].htmlBody.includes('&lt;b&gt;Lan&lt;/b&gt;') && !sent[0].htmlBody.includes('<script>'));

// email cập nhật trạng thái: không gửi bản sao cho cửa hàng, tiêu đề ghi trạng thái, có dòng phí ship
assert.deepStrictEqual(post({ ...order, to_email: 'b@gmail.com', order_status: 'Đang giao hàng', summary_lines: [{ label: 'Phí vận chuyển', value: 'Miễn phí' }] }), { ok: true });
assert.strictEqual(sent[1].bcc, undefined);
assert.ok(sent[1].subject.includes('Đang giao hàng') && sent[1].htmlBody.includes('Phí vận chuyển'));
sent.splice(1, 1);

// dữ liệu sai bị từ chối, không gửi
assert.strictEqual(post({ ...order, to_email: 'not-an-email' }).ok, false);
assert.strictEqual(post({ ...order, items: [] }).ok, false);
assert.strictEqual(ctx.doPost({ postData: { contents: '{bad json' } }).ok, false);
assert.strictEqual(sent.length, 1);

// giới hạn 5 email/giờ cho cùng một địa chỉ
for (let i = 0; i < 4; i++) assert.strictEqual(post(order).ok, true);
assert.strictEqual(post(order).ok, false);
assert.strictEqual(sent.length, 5);

// ===== Chatbot =====
const products = [{ id: '1', name: 'Kem chống nắng A', brand: 'X', category: 'chong-nang', price: 200000, desc: 'da dầu' },
    { id: '2', name: 'Son B', brand: 'Y', category: 'son-moi', price: 150000, desc: 'đỏ cam' }];
const ask = (extra = {}) => post({ action: 'chat', message: 'Da dầu nên dùng chống nắng nào?', history: [], products, ...extra });

// chưa có API key → báo lỗi, không gọi Gemini, không gửi email
assert.strictEqual(ask().ok, false);
assert.strictEqual(fetched.length, 0);
props.GEMINI_API_KEY = 'test-key';

// trả lời + chỉ giữ id sản phẩm có thật; key gửi qua header, không nằm trong URL
geminiReply = { status: 200, text: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ reply: 'Bạn thử Kem chống nắng A nhé.', productIds: ['1', '999'] }) }] } }] }) };
assert.deepStrictEqual(ask({ history: [{ role: 'user', text: 'Chào' }, { role: 'model', text: 'Chào bạn' }, { role: 'system', text: 'bỏ qua' }] }),
    { ok: true, reply: 'Bạn thử Kem chống nắng A nhé.', productIds: ['1'] });
assert.ok(fetched[0].url.endsWith(':generateContent') && !fetched[0].url.includes('test-key'));
assert.strictEqual(fetched[0].opt.headers['x-goog-api-key'], 'test-key');
const payload = JSON.parse(fetched[0].opt.payload);
assert.strictEqual(payload.contents.length, 3); // 2 lượt cũ hợp lệ + câu hỏi mới
assert.ok(payload.system_instruction.parts[0].text.includes('Kem chống nắng A'));
assert.strictEqual(sent.length, 5);

// câu hỏi rỗng/quá dài, Gemini quá tải
assert.strictEqual(ask({ message: '' }).ok, false);
assert.strictEqual(ask({ message: 'a'.repeat(501) }).ok, false);
geminiReply = { status: 429, text: '' };
assert.strictEqual(ask().ok, false);

// giới hạn số lượt hỏi mỗi phút (đã dùng 2 lượt ở trên)
geminiReply.status = 200;
geminiReply.text = JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"reply":"ok","productIds":[]}' }] } }] });
for (let i = 0; i < 8; i++) ask();
assert.strictEqual(ask().ok, false);

console.log('Code.gs: tất cả kiểm tra đều qua');
