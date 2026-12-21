/**
 * Gửi email xác nhận đơn hàng bằng Gmail của cửa hàng (Google Apps Script, miễn phí).
 * Cách triển khai: xem setup/email-script/README.md
 *
 * Web gửi POST (JSON) tới URL Web app này sau khi tạo đơn; script gửi email cho khách
 * và gửi bản sao (BCC) về Gmail của cửa hàng để biết có đơn mới.
 * Giới hạn Gmail thường: 100 người nhận/ngày (mỗi đơn dùng 2 nếu bật NOTIFY_SHOP).
 *
 * Chatbot tư vấn mỹ phẩm: web gửi { action: 'chat', message, history, products } → script gọi Gemini API
 * bằng API key lưu trong Script Properties (GEMINI_API_KEY), nên key không nằm trong mã web hay GitHub.
 */

const NOTIFY_SHOP = true;         // true = gửi bản sao mỗi đơn về Gmail cửa hàng
const MAX_PER_EMAIL_PER_HOUR = 5; // chống lạm dụng: tối đa số email/giờ cho một địa chỉ nhận
const GEMINI_MODEL = 'gemini-flash-latest'; // bản Flash mới nhất (gói miễn phí); đổi tên model tại đây nếu cần
const CHAT_MAX_PER_MINUTE = 10;   // gói miễn phí của Gemini giới hạn số lượt gọi mỗi phút
const STATUS_NOTES = {
    'Chờ duyệt': 'cửa hàng sẽ kiểm tra và duyệt đơn, duyệt xong sẽ đóng gói và giao hàng ngay.',
    'Đang giao hàng': 'đơn đã được duyệt và đang trên đường giao tới bạn.',
    'Đã hủy': 'đơn hàng đã bị hủy. Liên hệ cửa hàng nếu bạn cần hỗ trợ.',
};

function doPost(e) {
    try {
        const d = JSON.parse(e.postData.contents);
        if (d && d.action === 'chat') return reply(chat(d));
        const error = validate(d);
        if (error) return reply({ ok: false, error });

        // URL Web app là công khai → giới hạn số email gửi tới cùng một địa chỉ
        const cache = CacheService.getScriptCache();
        const key = 'n:' + d.to_email.toLowerCase();
        const sent = Number(cache.get(key) || 0);
        if (sent >= MAX_PER_EMAIL_PER_HOUR) return reply({ ok: false, error: 'Gửi quá nhiều email tới địa chỉ này, thử lại sau.' });

        const isNew = !d.order_status || d.order_status === 'Chờ duyệt';
        const subject = isNew ? `Xác nhận đơn hàng #${d.order_id} - ${d.shop_name}` : `Đơn hàng #${d.order_id}: ${d.order_status} - ${d.shop_name}`;
        const options = { to: d.to_email, subject, htmlBody: buildHtml(d), name: d.shop_name };
        // Bản sao chỉ gửi khi có đơn mới (báo cửa hàng vào duyệt), không gửi lại khi cập nhật trạng thái
        if (NOTIFY_SHOP && isNew) options.bcc = Session.getEffectiveUser().getEmail();
        MailApp.sendEmail(options);

        cache.put(key, String(sent + 1), 3600);
        return reply({ ok: true });
    } catch (err) {
        return reply({ ok: false, error: String(err && err.message || err) });
    }
}

// Mở URL bằng trình duyệt để kiểm tra script đã chạy
function doGet() {
    return reply({
        ok: true, message: 'Email script đang hoạt động', remainingToday: MailApp.getRemainingDailyQuota(),
        chatbot: Boolean(PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY')),
    });
}

function validate(d) {
    if (!d || typeof d !== 'object') return 'Dữ liệu không hợp lệ';
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(String(d.to_email || ''))) return 'Email người nhận không hợp lệ';
    if (!d.order_id || !Array.isArray(d.items) || d.items.length === 0 || d.items.length > 50) return 'Thiếu thông tin đơn hàng';
    if (JSON.stringify(d).length > 20000) return 'Dữ liệu quá lớn';
    return '';
}

// ===================== Chatbot tư vấn mỹ phẩm (Gemini API) =====================

const CHAT_SYSTEM = [
    'Bạn là trợ lý tư vấn của cửa hàng mỹ phẩm Cosmetics Store. Luôn trả lời bằng tiếng Việt, thân thiện, ngắn gọn (tối đa khoảng 120 từ).',
    'Chỉ gợi ý sản phẩm có trong DANH SÁCH SẢN PHẨM bên dưới, ghi đúng tên và giá; không bịa sản phẩm, giá hay khuyến mãi.',
    'Hỏi thêm loại da, nhu cầu hoặc ngân sách nếu khách chưa nói rõ. Câu hỏi về bệnh da nghiêm trọng thì khuyên gặp bác sĩ da liễu.',
    'Câu hỏi không liên quan tới mỹ phẩm, làm đẹp hay mua hàng thì lịch sự từ chối.',
    'Trả về JSON: "reply" là câu trả lời; "productIds" là id (tối đa 4) của các sản phẩm được nhắc tới trong câu trả lời.',
].join('\n');

function chat(d) {
    const message = String(d.message || '').trim();
    const history = Array.isArray(d.history) ? d.history.slice(-10) : [];
    const products = Array.isArray(d.products) ? d.products.slice(0, 200) : [];
    if (!message || message.length > 500) return { ok: false, error: 'Câu hỏi cần từ 1 đến 500 ký tự.' };
    if (JSON.stringify(d).length > 80000) return { ok: false, error: 'Dữ liệu quá lớn' };

    const key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!key) return { ok: false, error: 'Cửa hàng chưa cấu hình GEMINI_API_KEY cho chatbot.' };

    // URL Web app là công khai → giới hạn tổng số lượt hỏi mỗi phút
    const cache = CacheService.getScriptCache();
    const bucket = 'chat:' + Math.floor(Date.now() / 60000);
    const used = Number(cache.get(bucket) || 0);
    if (used >= CHAT_MAX_PER_MINUTE) return { ok: false, error: 'Trợ lý đang bận, bạn thử lại sau ít phút nhé.' };
    cache.put(bucket, String(used + 1), 120);

    const catalog = products.map(p => [p.id, p.name, p.brand, p.category, p.price + 'đ', p.desc]
        .map(v => String(v == null ? '' : v).replace(/[|\n]/g, ' ').slice(0, 160)).join(' | ')).join('\n');
    const contents = history
        .filter(h => h && (h.role === 'user' || h.role === 'model') && h.text)
        .map(h => ({ role: h.role, parts: [{ text: String(h.text).slice(0, 1000) }] }))
        .concat([{ role: 'user', parts: [{ text: message }] }]);

    const res = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + GEMINI_MODEL + ':generateContent', {
        method: 'post',
        contentType: 'application/json',
        headers: { 'x-goog-api-key': key },
        muteHttpExceptions: true,
        payload: JSON.stringify({
            system_instruction: { parts: [{ text: CHAT_SYSTEM + '\n\nDANH SÁCH SẢN PHẨM (id | tên | thương hiệu | danh mục | giá | mô tả):\n' + catalog }] },
            contents: contents,
            generationConfig: {
                temperature: 0.4,
                responseMimeType: 'application/json',
                responseSchema: {
                    type: 'OBJECT',
                    properties: { reply: { type: 'STRING' }, productIds: { type: 'ARRAY', items: { type: 'STRING' } } },
                    required: ['reply', 'productIds'],
                },
            },
        }),
    });
    const status = res.getResponseCode();
    if (status === 429) return { ok: false, error: 'Trợ lý đang quá tải, bạn thử lại sau ít phút nhé.' };
    if (status !== 200) return { ok: false, error: 'Gemini API lỗi ' + status };

    const body = JSON.parse(res.getContentText());
    const parts = (((body.candidates || [])[0] || {}).content || {}).parts || [];
    const answer = JSON.parse(parts.map(p => p.text || '').join('') || '{}');
    // Chỉ trả về id có thật trong danh sách cửa hàng gửi lên
    const known = products.map(p => String(p.id));
    const productIds = (answer.productIds || []).map(String).filter(id => known.indexOf(id) !== -1).slice(0, 4);
    return { ok: true, reply: String(answer.reply || '').slice(0, 2000), productIds: productIds };
}

// Mọi giá trị đều do trình duyệt gửi lên → escape trước khi chèn vào HTML
function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function buildHtml(d) {
    const rows = d.items.map(i => `
        <tr>
            <td style="padding:8px 0;border-bottom:1px solid #f6d9e5">${esc(i.name)} <span style="color:#7d5f6d">× ${esc(i.quantity)}</span></td>
            <td style="padding:8px 0;border-bottom:1px solid #f6d9e5;text-align:right;white-space:nowrap">${esc(i.total)}</td>
        </tr>`).join('');
    // Tạm tính / giảm giá / phí ship (nếu web gửi kèm)
    const lines = (Array.isArray(d.summary_lines) ? d.summary_lines.slice(0, 5) : []).map(l => `
        <tr><td style="padding:4px 0;color:#7d5f6d">${esc(l.label)}</td><td style="padding:4px 0;text-align:right">${esc(l.value)}</td></tr>`).join('');

    return `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#3a1d2c">
        <h2 style="color:#c92f6f;margin-bottom:4px">${esc(d.shop_name)}</h2>
        <p>Chào <strong>${esc(d.to_name)}</strong>,</p>
        <p>Cảm ơn bạn đã đặt hàng lúc ${esc(d.order_date)}. Mã đơn của bạn: <strong>#${esc(d.order_id)}</strong></p>
        ${d.order_status ? `<p style="padding:8px 12px;background:#fff0f6;border-radius:8px">Trạng thái: <strong>${esc(d.order_status)}</strong> —
            ${esc(STATUS_NOTES[d.order_status] || '')}</p>` : ''}
        <table style="width:100%;border-collapse:collapse;font-size:14px">${rows}${lines}
            <tr><td style="padding:10px 0"><strong>Tổng cộng</strong></td>
                <td style="padding:10px 0;text-align:right;color:#c92f6f"><strong>${esc(d.order_total)}</strong></td></tr>
        </table>
        <p><strong>Thanh toán:</strong> ${esc(d.payment_method)}<br>${esc(d.payment_instructions)}</p>
        <p><strong>Giao tới:</strong> ${esc(d.shipping_address)}<br><strong>SĐT:</strong> ${esc(d.phone)}</p>
        <p style="color:#7d5f6d;font-size:12px">Email được gửi tự động, vui lòng không trả lời nếu không cần hỗ trợ.</p>
    </div>`;
}

function reply(obj) {
    return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
