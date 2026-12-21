/**
 * Chat Module - Trợ lý tư vấn mỹ phẩm bằng AI
 * Khung chat nổi ở góc màn hình: gửi câu hỏi, lịch sử trò chuyện và danh sách sản phẩm còn hàng tới
 * Google Apps Script (gọi Gemini API), nhận câu trả lời kèm id các sản phẩm được gợi ý.
 */
import * as api from './api.js';
import { escapeHtml, formatPrice } from './components.js';

const SUGGESTIONS = ['Da dầu mụn nên dùng gì?', 'Kem chống nắng cho da nhạy cảm', 'Son màu đỏ dưới 300.000đ'];
const history = [];  // Các lượt trước: { role: 'user' | 'model', text }
let catalog = null;  // Danh sách sản phẩm, tải ở câu hỏi đầu tiên
let busy = false;

/** Thêm nút "Tư vấn AI" và khung chat vào trang */
export function initChat() {
    document.body.insertAdjacentHTML('beforeend', `
        <button type="button" class="chat-fab" id="chat-fab" aria-label="Tư vấn AI" aria-expanded="false" aria-controls="chat-panel">
            <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A1.5 1.5 0 0 1 4 14.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M8.5 9.5h7M8.5 12.5h4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
            <span>Tư vấn AI</span>
        </button>
        <section class="chat-panel" id="chat-panel" role="dialog" aria-labelledby="chat-title" hidden>
            <header class="chat-head">
                <div>
                    <strong id="chat-title">Trợ lý làm đẹp AI</strong>
                    <small>Gợi ý sản phẩm theo làn da và ngân sách của bạn</small>
                </div>
                <button type="button" class="chat-close" aria-label="Đóng khung chat">&times;</button>
            </header>
            <div class="chat-log" id="chat-log" aria-live="polite">
                <div class="chat-msg bot">Chào bạn 💕 Mình có thể tư vấn sản phẩm theo loại da, nhu cầu và ngân sách. Bạn đang tìm gì nào?</div>
                <div class="chat-suggest">${SUGGESTIONS.map(s => `<button type="button" class="chat-chip">${escapeHtml(s)}</button>`).join('')}</div>
            </div>
            <form class="chat-form" id="chat-form">
                <label for="chat-input" class="visually-hidden">Câu hỏi cho trợ lý</label>
                <input type="text" id="chat-input" name="message" maxlength="500" autocomplete="off" placeholder="Nhập câu hỏi của bạn...">
                <button type="submit" class="chat-send" aria-label="Gửi câu hỏi">
                    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>
                </button>
            </form>
            <p class="chat-note">Trợ lý AI có thể nhầm lẫn, bạn xem kỹ thông tin sản phẩm trước khi mua nhé.</p>
        </section>
    `);
    document.body.classList.add('has-chat');

    const fab = document.getElementById('chat-fab');
    const panel = document.getElementById('chat-panel');
    const form = document.getElementById('chat-form');
    const input = document.getElementById('chat-input');

    const setOpen = open => {
        panel.hidden = !open;
        fab.setAttribute('aria-expanded', String(open));
        if (open) input.focus();
        else fab.focus();
    };
    fab.addEventListener('click', () => setOpen(panel.hidden));
    panel.querySelector('.chat-close').addEventListener('click', () => setOpen(false));
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') setOpen(false); });
    panel.addEventListener('click', e => {
        const chip = e.target.closest('.chat-chip');
        if (chip) ask(chip.textContent);
        // Màn hình nhỏ: bấm vào sản phẩm gợi ý thì thu khung chat để xem trang sản phẩm
        if (e.target.closest('.chat-product') && window.innerWidth < 640) setOpen(false);
    });
    form.addEventListener('submit', e => {
        e.preventDefault();
        ask(input.value);
        input.value = '';
    });
}

async function ask(raw) {
    const text = raw.trim();
    if (!text || busy) return;
    busy = true;
    const log = document.getElementById('chat-log');
    const send = document.querySelector('.chat-send');
    send.disabled = true;
    log.querySelector('.chat-suggest')?.remove();
    log.insertAdjacentHTML('beforeend', `<div class="chat-msg user">${escapeHtml(text)}</div>`);
    log.insertAdjacentHTML('beforeend', '<div class="chat-msg bot is-typing" aria-label="Trợ lý đang trả lời"><span></span><span></span><span></span></div>');
    const typing = log.lastElementChild;
    log.scrollTop = log.scrollHeight;

    try {
        catalog ||= (await api.getAllProducts()).filter(p => p.stock > 0); // không gợi ý sản phẩm hết hàng
        const result = await api.askAI({
            message: text,
            history: history.slice(-10),
            products: catalog.map(p => ({ id: String(p.id), name: p.name, brand: p.brand, category: p.category, price: p.price, desc: p.description_short })),
        });
        history.push({ role: 'user', text }, { role: 'model', text: result.reply });
        const picks = result.productIds.map(id => catalog.find(p => String(p.id) === id)).filter(Boolean);
        typing.outerHTML = BotMessage(result.reply, picks);
    } catch (error) {
        typing.outerHTML = `<div class="chat-msg bot is-error">${escapeHtml(error.message)}</div>`;
    } finally {
        busy = false;
        send.disabled = false;
        log.scrollTop = log.scrollHeight;
    }
}

function BotMessage(reply, products) {
    const cards = products.map(p => `
        <a class="chat-product" href="#/product/${encodeURIComponent(p.id)}">
            <img src="${escapeHtml(p.image)}" alt="" width="48" height="48" loading="lazy">
            <span>${escapeHtml(p.name)}</span>
            <strong>${formatPrice(p.price)}</strong>
        </a>`).join('');
    return `<div class="chat-msg bot">${escapeHtml(reply).replace(/\n/g, '<br>')}${cards ? `<div class="chat-products">${cards}</div>` : ''}</div>`;
}
