# Hướng dẫn cài đặt

Hướng dẫn đầy đủ nằm ở [README chính — mục Cài đặt & chạy dự án](../README.md#cài-đặt--chạy-dự-án). Tóm tắt:

1. Cài **Node.js 22 trở lên** (https://nodejs.org, kiểm tra: `node -v`) và **XAMPP** (https://www.apachefriends.org).
2. XAMPP Control Panel → **Start** ở dòng **MySQL**.
3. Mở cửa sổ lệnh tại thư mục dự án: `npm install` (1 lần) rồi `npm start` → mở **http://localhost:3000**
   (lần đầu server tự tạo CSDL và dữ liệu mẫu). Dừng server: **Ctrl + C**.

Xem dữ liệu bằng phpMyAdmin: Start thêm **Apache** trong XAMPP → http://localhost/phpmyadmin → CSDL `mypham`.

## Thư mục này còn có
- [`email-script/`](email-script/README.md) — script Google Apps Script gửi email xác nhận đơn bằng Gmail (miễn phí),
  làm cầu nối cho chatbot Gemini, và hướng dẫn triển khai.
