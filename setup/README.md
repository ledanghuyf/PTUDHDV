# Hướng dẫn cài đặt

Hướng dẫn đầy đủ nằm ở [README chính — mục Cài đặt & chạy dự án](../README.md#cài-đặt--chạy-dự-án). Tóm tắt:

1. Cài **Node.js 22 trở lên** (https://nodejs.org, kiểm tra: `node -v`) và **XAMPP** (https://www.apachefriends.org).
2. Mở XAMPP Control Panel → **Start** ở dòng **MySQL**.
3. Trong thư mục gốc dự án, chạy:
   ```bash
   npm install       # cài thư viện (1 lần)
   npm run db:init   # tạo CSDL "mypham" + bảng + dữ liệu mẫu (1 lần)
   npm start         # chạy server: API + trang web
   ```
4. Mở **http://localhost:3000**

Xem dữ liệu bằng phpMyAdmin: Start thêm **Apache** trong XAMPP → http://localhost/phpmyadmin → CSDL `mypham`.

## Thư mục này còn có
- [`email-script/`](email-script/README.md) — script Google Apps Script gửi email xác nhận đơn bằng Gmail (miễn phí),
  làm cầu nối cho chatbot Gemini, và hướng dẫn triển khai.
