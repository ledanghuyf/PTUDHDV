# Hướng dẫn cài đặt

Hướng dẫn đầy đủ nằm ở [README chính — mục Cài đặt & chạy dự án](../README.md#cài-đặt--chạy-dự-án). Tóm tắt:

1. Cài **Node.js 22 trở lên** (https://nodejs.org, kiểm tra: `node -v`) và **XAMPP** (https://www.apachefriends.org).
2. Bấm đúp [`windows/tao-bieu-tuong.vbs`](windows/) (1 lần) → Desktop có biểu tượng **Cosmetics Store** và **Tắt Cosmetics Store**.
3. Mỗi lần dùng: XAMPP Control Panel → **Start** ở dòng **MySQL** → bấm đúp **Cosmetics Store** trên Desktop.
   Server chạy ẩn, trình duyệt tự mở **http://localhost:3000** (lần đầu tự cài thư viện và tạo CSDL).

Muốn chạy bằng cửa sổ lệnh: `npm install` (1 lần) rồi `npm start`.

Xem dữ liệu bằng phpMyAdmin: Start thêm **Apache** trong XAMPP → http://localhost/phpmyadmin → CSDL `mypham`.

## Thư mục này còn có
- [`windows/`](windows/) — chạy / tắt website bằng bấm đúp (không cần terminal), icon của biểu tượng Desktop.
- [`email-script/`](email-script/README.md) — script Google Apps Script gửi email xác nhận đơn bằng Gmail (miễn phí),
  làm cầu nối cho chatbot Gemini, và hướng dẫn triển khai.
