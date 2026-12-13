# Phát Triển Ứng Dụng Hướng Dịch Vụ

## Đề tài
**Xây dựng hệ thống Website bán mỹ phẩm trực tuyến**

Website bán mỹ phẩm dạng SPA (HTML, CSS, JavaScript) xây dựng theo hướng dịch vụ: giao diện không tự lưu dữ liệu
mà gọi các dịch vụ qua API:

| Dịch vụ | Vai trò trong hệ thống |
|---------|------------------------|
| **RESTful API** (Node.js + Express) | Sản phẩm, đơn hàng, tài khoản, đánh giá, mã giảm giá, nội dung trang; đăng nhập bằng token (JWT), phân quyền Khách hàng / Quản lý |
| **CSDL MySQL** (XAMPP – MariaDB) | Lưu toàn bộ dữ liệu trong 8 bảng có khóa ngoại (xem [CSDL & API](#csdl--api)) |
| **API đơn vị hành chính Việt Nam** ([provinces.open-api.vn](https://provinces.open-api.vn)) | Chọn Tỉnh/Thành phố → Phường/Xã khi nhập địa chỉ giao hàng |
| **VietQR** ([vietqr.io](https://vietqr.io)) | Tạo mã QR chuyển khoản đúng số tiền và nội dung đơn |
| **Google Apps Script** | Gửi email xác nhận / cập nhật trạng thái đơn bằng Gmail của cửa hàng; làm cầu nối gọi Gemini API (giữ kín API key) |
| **Gemini API** ([Google AI Studio](https://aistudio.google.com)) | Chatbot **tư vấn mỹ phẩm**: trả lời theo loại da, nhu cầu, ngân sách và gợi ý sản phẩm có trong cửa hàng |
| **Google Identity Services** | **Đăng nhập / đăng ký bằng tài khoản Google** |

## Thông tin sinh viên
| Họ và tên | MSSV | Lớp | Email |
|-----------|------|-----|-------|
| Lê Đăng Huy | 110123013 | DA23TTA | ledanghuy@student.tvu.edu.vn |
| Phan Trần Trường Huy | 110123014 | DA23TTA | |

- **GVHD:** ThS. Ngô Thanh Huy

## Cài đặt & chạy dự án

### Yêu cầu
- **Node.js 22 trở lên** — tải bản LTS tại https://nodejs.org (kiểm tra bằng lệnh `node -v`)
- **XAMPP** (có MySQL/MariaDB) — tải tại https://www.apachefriends.org
- Trình duyệt Chrome / Edge / Firefox bản mới

### Cách 1 — Không cần terminal (Windows, bấm đúp)
1. **Lần đầu trên mỗi máy:** bấm đúp file `setup\windows\tao-bieu-tuong.vbs` → Desktop có 2 biểu tượng
   **Cosmetics Store** (mở web) và **Tắt Cosmetics Store** (tắt web).
2. **Mỗi lần dùng:** mở **XAMPP Control Panel** → **Start** ở dòng **MySQL** → bấm đúp **Cosmetics Store** trên Desktop.
   Server chạy ẩn (không hiện cửa sổ lệnh), trình duyệt tự mở http://localhost:3000.
3. Dùng xong: bấm đúp **Tắt Cosmetics Store** (hoặc cứ để đó, tắt máy là tự tắt).

Lần đầu bấm, server tự cài thư viện (`npm install`, khoảng 1 phút) và tự tạo CSDL `mypham` + dữ liệu mẫu.
Mở web khi chưa Start MySQL thì trang báo "Chưa kết nối được CSDL MySQL"; Start MySQL rồi tải lại trang là được
(server tự kết nối lại, không cần mở lại). Lỗi khi khởi động ghi trong file `server.log` ở thư mục dự án.
Các file này nằm trong `setup/windows/`: `mo-web.vbs`, `tat-web.vbs`, `tao-bieu-tuong.vbs`.

### Cách 2 — Chạy bằng cửa sổ lệnh
1. Mở **XAMPP Control Panel** → bấm **Start** ở dòng **MySQL** (để chạy suốt lúc dùng web).
2. Mở cửa sổ lệnh tại thư mục dự án:
```bash
git clone https://github.com/ledanghuyf/PTUDHDV.git
cd PTUDHDV
npm install        # cài Express, mysql2, jsonwebtoken — chỉ cần chạy 1 lần
npm start          # chạy server: API + trang web (lần đầu tự tạo CSDL "mypham", 8 bảng, 100 sản phẩm mẫu)
```
3. Mở trình duyệt vào **http://localhost:3000**. Dừng server: bấm **Ctrl + C** trong cửa sổ lệnh.

Những lần sau: bật MySQL trong XAMPP rồi `npm start`.

> `npm start` chạy `server/index.js` (Node.js + Express): vừa phục vụ trang web (thư mục `src`) vừa cung cấp
> RESTful API ở `/api/...` (`/api/products`, `/api/orders`, `/api/auth/login`...). Mọi dữ liệu lưu trong MySQL,
> xem bằng **phpMyAdmin** (http://localhost/phpmyadmin → CSDL `mypham`, cần Start thêm Apache trong XAMPP).

**Lưu ý:**
- Mặc định server kết nối MySQL của XAMPP bằng tài khoản `root` không mật khẩu. Đặt mật khẩu MySQL hoặc muốn đổi
  cổng web / tên CSDL: sao chép `.env.example` thành `.env` rồi sửa (file `.env` không lên GitHub).
- Nên đặt `JWT_SECRET` trong `.env` (chuỗi ngẫu nhiên), nếu không mỗi lần khởi động lại server mọi người phải đăng nhập lại.
- **Không** mở `src/index.html` bằng cách nhấp đúp (`file:///...`) hay Live Server: trang phải mở qua server ở `http://localhost:3000`.

### Tài khoản để dùng thử
| Vai trò | Cách có tài khoản |
|---------|-------------------|
| Khách hàng | Tự đăng ký ở nút **Đăng nhập / Đăng ký** trên header |
| Quản lý | Tài khoản `quanly` (mật khẩu chủ dự án giữ riêng). Người khác tải dự án về: đăng ký 1 tài khoản trên web, rồi vào phpMyAdmin → CSDL `mypham` → tab **SQL** chạy `UPDATE users SET role = 'manager' WHERE email = 'email-cua-ban@gmail.com';` → đăng xuất, đăng nhập lại → vào được **Trang quản lý** (`#/admin`) |

Mã giảm giá mẫu: `WELCOME10` (giảm 10%, tối đa 50.000₫), `FREESHIP` (đơn từ 199.000₫), `GIAM50K` (đơn từ 500.000₫).

### Cấu hình riêng (không bắt buộc): mã QR chuyển khoản, email, chatbot AI, đăng nhập Google
Không cấu hình thì web vẫn chạy đầy đủ, chỉ là lựa chọn "Chuyển khoản ngân hàng" bị khóa, không gửi email,
không có nút "Tư vấn AI" và nút "Đăng nhập với Google".
Muốn bật, sao chép file mẫu rồi điền thông tin (file này **không bị đưa lên GitHub**):
```bash
copy src\js\config.local.example.js src\js\config.local.js     # Windows (CMD)
cp src/js/config.local.example.js src/js/config.local.js       # macOS / Linux / Git Bash
```
Chi tiết điền tài khoản ngân hàng và URL script email: xem mục [Cấu hình thanh toán chuyển khoản](#cấu-hình-thanh-toán-chuyển-khoản-miễn-phí)
và [Cấu hình gửi email](#cấu-hình-gửi-email-xác-nhận-về-gmail-google-apps-script--miễn-phí) bên dưới;
chatbot và đăng nhập Google: xem [Cấu hình chatbot AI](#cấu-hình-chatbot-tư-vấn-ai-gemini-api--miễn-phí)
và [Cấu hình đăng nhập Google](#cấu-hình-đăng-nhập-bằng-google-miễn-phí).

### Kiểm tra tự động
```bash
npm test
```
Chạy kiểm tra tính tiền (mã giảm giá, phí ship), băm mật khẩu / token, **toàn bộ RESTful API trên MySQL**
(đăng ký, đăng nhập, phân quyền, đặt hàng, tra cứu, duyệt đơn, mã giảm giá, đánh giá, đăng nhập Google — chạy trên
CSDL riêng `mypham_test`, không đụng dữ liệu thật) và script Apps Script (email, chatbot — giả lập).
Kiểm tra API cần MySQL đang chạy; MySQL tắt thì nhóm này được bỏ qua.

### Lỗi thường gặp
| Hiện tượng | Cách xử lý |
|------------|------------|
| Trang báo "Chưa kết nối được CSDL MySQL" | Mở XAMPP Control Panel → **Start** ở dòng MySQL, rồi tải lại trang (server tự kết nối lại) |
| Bấm đúp "Cosmetics Store" báo "Không khởi động được website" | Chưa cài Node.js, hoặc cổng 3000 đang bị chương trình khác dùng; xem lỗi trong `server.log` |
| Trang báo "Không kết nối được máy chủ" | Chưa chạy `npm start`, hoặc đang mở bằng `file:///` |
| `npm start` báo cổng 3000 đang bị dùng | Tắt chương trình khác đang dùng cổng 3000 (VD: server cũ còn chạy) hoặc đổi `PORT` trong `.env` |
| Đăng nhập xong bị báo "Phiên đăng nhập đã hết hạn" | Token hết hạn (7 ngày) hoặc server đổi `JWT_SECRET`: đăng nhập lại |
| `npm` / `node` không được nhận diện | Chưa cài Node.js hoặc chưa mở lại cửa sổ lệnh sau khi cài |
| Sửa code mà trình duyệt không thấy thay đổi | Bấm **Ctrl + Shift + R** để tải lại hẳn |
| Banner đứng yên, không có hiệu ứng | Windows đang tắt *Cài đặt → Trợ năng → Hiệu ứng hình ảnh → Hiệu ứng hoạt ảnh* |
| Muốn xóa dữ liệu thử, về dữ liệu gốc | Chạy `npm run db:init -- --reset` (**xóa sạch** các bảng của CSDL `mypham` rồi nạp lại dữ liệu mẫu) |

## Mô tả
Ứng dụng web bán mỹ phẩm dạng SPA (Single Page Application - không reload trang).

### Phía khách hàng
- Trang chủ: banner động (chữ đổi luân phiên, bộ mỹ phẩm bay nhẹ, vệt sáng, lấp lánh) → dải cam kết dịch vụ
  → 3 ô khuyến mãi theo nhóm → **Deal hot** → dải thương hiệu chạy ngang → **Gợi ý cho bạn**
  (sản phẩm Quản lý gắn "Nổi bật" lên trước)
- Header 2 tầng: logo, ô tìm kiếm, tài khoản, tra cứu đơn, yêu thích, giỏ hàng + thanh danh mục; thanh thông báo khuyến mãi
- **Đăng nhập / Đăng ký** (`#/dang-nhap`, `#/dang-ky`): đăng nhập bằng email, số điện thoại hoặc tên tài khoản;
  trang **Tài khoản** (`#/tai-khoan`) xem lịch sử đơn hàng, **sửa họ tên / email / SĐT**, **đổi mật khẩu**
  (tài khoản Google chưa có mật khẩu thì đặt mới), **tự hủy đơn** khi còn "Chờ duyệt"; khi đã đăng nhập, thanh toán
  tự điền họ tên / SĐT / email và đơn được gắn với tài khoản
- **Đăng nhập với Google**: khách mới tự tạo tài khoản; email đã đăng ký thì liên kết vào tài khoản sẵn có
- **Tư vấn AI** (nút góc phải): hỏi "da dầu mụn nên dùng gì?", "son đỏ dưới 300k"... → trợ lý trả lời và hiện
  thẻ sản phẩm còn hàng trong shop để bấm xem ngay; nhớ ngữ cảnh các câu hỏi trước
- Danh sách sản phẩm: tìm kiếm, lọc theo danh mục / **thương hiệu** / khoảng giá, sắp xếp (bán chạy, đánh giá,
  **giảm giá nhiều**, giá), nút **Xóa bộ lọc**
- Giá khuyến mãi: giá gốc gạch ngang + nhãn **-x%** + "Tiết kiệm ..."
- Chi tiết sản phẩm: mô tả đầy đủ, đánh giá, **Thêm vào giỏ** / **Mua ngay**, **Yêu thích**
- **Yêu thích** (trái tim), trang `#/wishlist`: khách vãng lai lưu trong trình duyệt; đã đăng nhập thì lưu vào bảng
  `wishlists` (đăng nhập ở máy khác vẫn thấy), sản phẩm đã thích trước khi đăng nhập được gộp vào tài khoản
- Giỏ hàng: thanh **"Mua thêm X để được miễn phí vận chuyển"**, xóa sản phẩm có **Hoàn tác**
- Thanh toán:
  - Địa chỉ theo đơn vị hành chính mới (Tỉnh/Thành phố → Phường/Xã, sau sáp nhập 01/07/2025) + Địa chỉ cụ thể
    (số nhà, tên đường, thôn/ấp... gộp một ô); email và ghi chú không bắt buộc
  - **Mã giảm giá** (giảm %, giảm tiền, miễn phí ship), phí vận chuyển + miễn phí ship theo ngưỡng
  - Báo lỗi ngay dưới ô nhập, nút "Xác nhận đặt hàng" chỉ bật khi đủ thông tin và ghi rõ còn thiếu gì
  - Số điện thoại tự bỏ dấu cách, đổi `+84` thành `0`
  - COD hoặc chuyển khoản: chọn chuyển khoản là hiện ngay mã **VietQR** đúng số tiền và nội dung `CS<mã đơn>`
- **Tra cứu đơn hàng** (`#/tra-cuu`) bằng mã đơn + số điện thoại, có thanh trạng thái Chờ duyệt → Đang giao → Đã giao
- Email xác nhận đơn và email khi đơn được duyệt/hủy (Google Apps Script)
- Giao diện điện thoại: thanh điều hướng nhanh, không tràn ngang

### Trang quản lý (`#/admin`, tài khoản vai trò **Quản lý**)
- **Đơn hàng**: duyệt (trừ kho chính thức) / từ chối / đã giao; thống kê; tự cập nhật mỗi 10 giây và báo đơn mới
  (thông báo trên trang, số đơn chờ trên tab, thông báo trình duyệt nếu bật) + email bản sao về Gmail cửa hàng
- **Sản phẩm**: thêm / sửa (tên, thương hiệu, danh mục, giá bán, giá gốc, tồn kho, ảnh, mô tả, nhãn Nổi bật) / xóa;
  tìm kiếm, lọc danh mục, lọc **sắp hết / hết hàng**
- **Mã giảm giá**: tạo mã (%, tiền, freeship; đơn tối thiểu; giảm tối đa; hạn dùng), bật/tắt, xóa
- **Nội dung trang**: thanh thông báo, chữ trên banner, các cụm từ đổi luân phiên, phí ship, ngưỡng freeship,
  hotline, email liên hệ — lưu là khách thấy ngay

- **Tài khoản**: danh sách khách hàng & quản lý, số đơn của từng người; **cấp / gỡ quyền quản lý**
  (không tự gỡ quyền của chính mình)

### Tài khoản & bảo mật
- Tài khoản lưu ở bảng `users` (MySQL); vai trò `customer` (khách) hoặc `manager` (quản lý).
  Khách tự đăng ký; quyền quản lý chỉ do Quản lý cấp.
- **Server** kiểm tra mật khẩu và cấp **token JWT** (hạn 7 ngày); trình duyệt gửi token kèm mỗi request
  (`Authorization: Bearer ...`). Mọi API ghi dữ liệu quan trọng (sửa sản phẩm, duyệt đơn, mã giảm giá, nội dung trang,
  xem/cấp quyền tài khoản) chỉ chạy với token Quản lý. Quyền đọc lại từ CSDL mỗi request nên gỡ quyền có hiệu lực ngay.
- API không bao giờ trả về muối / mã băm mật khẩu. Khách tra cứu đơn phải nhập đúng số điện thoại; khách chỉ
  xem được đơn của mình; danh sách mã giảm giá chỉ Quản lý xem được (khách chỉ kiểm tra được mã mình nhập).
- Đặt hàng: **server tự tính lại tiền** theo giá trong CSDL, kiểm tồn kho, mã giảm giá, phí ship và lưu đơn + các dòng
  sản phẩm trong một giao dịch (transaction) — không tin số tiền trình duyệt gửi lên.
- Quản lý mặc định: tài khoản **`quanly`** (mật khẩu do chủ dự án giữ riêng, không ghi trong mã nguồn). Đăng nhập ở
  trang Đăng nhập chung, xong vào thẳng trang quản lý. Muốn đổi: tạo tài khoản mới, cấp quyền quản lý, rồi gỡ quyền
  tài khoản cũ.
- Mật khẩu băm **PBKDF2-SHA256** (100.000 vòng) với muối riêng từng tài khoản, không lưu mật khẩu gốc;
  mật khẩu cần ít nhất 8 ký tự, có cả chữ và số.
- Đăng nhập Google: server gửi ID token tới Google (`oauth2.googleapis.com/tokeninfo`) để xác minh, kiểm đúng
  Client ID, còn hạn, email đã xác minh. Tài khoản tạo bằng Google không có mật khẩu (lưu `googleId`).
- API key Gemini để trong Script Properties của Apps Script, không nằm trong mã web hay GitHub; script giới hạn
  số lượt hỏi mỗi phút và chỉ trả về id sản phẩm có thật.
- Duyệt / hủy đơn chạy trong một giao dịch có khóa dòng: 2 Quản lý bấm cùng lúc thì chỉ 1 người thành công,
  kho không bị trừ 2 lần; kho không đủ thì báo lỗi và không trừ gì.
- Đăng nhập sai 5 lần trong 15 phút (theo tài khoản + IP) thì tạm khóa đăng nhập tài khoản đó 15 phút.
- Hạn chế còn lại: chạy HTTP trên máy cá nhân (đưa lên mạng cần HTTPS); bộ đếm đăng nhập sai nằm trong bộ nhớ server
  (khởi động lại server thì đếm lại); trang "Đặt hàng thành công" (`#/order/<id>`) xem được bằng id đơn (id ngẫu nhiên, khó đoán).

## Quy trình đặt hàng & duyệt đơn

| Bước | Ai | Trạng thái | Kho |
|------|----|-----------|-----|
| Khách đặt hàng (từ giỏ hàng / Mua ngay) | Khách | Chờ duyệt | Chỉ kiểm tra còn đủ hàng, **chưa trừ** |
| Duyệt đơn (chuyển khoản: đối soát tiền về trước) | Quản lý | Đang giao hàng | **Trừ kho**, cộng lượt bán |
| Giao xong | Quản lý | Đã giao (đã thanh toán) | — |
| Từ chối đơn đang chờ / khách tự hủy đơn của mình | Quản lý / Khách | Đã hủy | Không đổi (đơn cũ đã trừ lúc đặt thì hoàn kho) |

Địa chỉ lấy từ API miễn phí [provinces.open-api.vn](https://provinces.open-api.vn) (v2: 34 tỉnh/thành, phường/xã
sau sáp nhập). Đơn lưu cả chuỗi địa chỉ (`address`) và mã tỉnh/phường (`addressDetail`, kiểu JSON),
cùng `subtotal`, `discount`, `couponCode`, `shippingFee`, `totalAmount`.

## CSDL & API

### Các bảng (MySQL, file tạo bảng: [`database/schema.sql`](database/schema.sql))
| Bảng | Nội dung | Khóa ngoại |
|------|----------|------------|
| `users` | Tài khoản: họ tên, email, SĐT, vai trò, muối + mã băm mật khẩu, googleId | — |
| `products` | Sản phẩm: tên, thương hiệu, danh mục, giá, giá gốc, tồn kho, lượt bán, ảnh, mô tả | — |
| `reviews` | Đánh giá: số sao, nhận xét, người viết | `productId` → products (xóa theo), `userId` → users |
| `coupons` | Mã giảm giá: loại (%, tiền, freeship), giá trị, đơn tối thiểu, giảm tối đa, hạn dùng | — |
| `orders` | Đơn hàng: thông tin khách, địa chỉ, tiền, thanh toán, trạng thái, thời điểm duyệt/hủy/giao | `userId` → users |
| `order_items` | Sản phẩm trong đơn: tên + giá lúc mua, số lượng | `orderId` → orders (xóa theo), `productId` → products |
| `wishlists` | Sản phẩm yêu thích của từng tài khoản (khóa chính: userId + productId) | `userId` → users, `productId` → products (cùng xóa theo) |
| `settings` | Nội dung trang do Quản lý chỉnh (thanh thông báo, banner, phí ship...) | — |

Dữ liệu mẫu ban đầu: [`database/seed.json`](database/seed.json) (100 sản phẩm, 3 mã giảm giá `WELCOME10`, `FREESHIP`,
`GIAM50K`, nội dung trang, tài khoản `quanly`), nạp bằng `npm run db:init`.

### RESTful API (server/routes)
| Phương thức | Đường dẫn | Quyền | Chức năng |
|-------------|-----------|-------|-----------|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/google` | Công khai | Đăng ký / đăng nhập → `{ token, user }` |
| GET | `/api/auth/me` | Đã đăng nhập | Thông tin tài khoản |
| PATCH | `/api/auth/me` | Đã đăng nhập | Sửa họ tên / email / SĐT; đổi mật khẩu (cần mật khẩu hiện tại) |
| GET | `/api/products`, `/api/products/:id` | Công khai | Danh sách / chi tiết sản phẩm |
| POST, PATCH, DELETE | `/api/products`, `/api/products/:id` | Quản lý | Thêm / sửa / xóa sản phẩm |
| GET, POST | `/api/reviews?productId=`, `/api/reviews` | Công khai | Xem / gửi đánh giá |
| POST | `/api/orders` | Công khai | Đặt hàng (server tính tiền, kiểm kho, mã giảm giá) |
| GET | `/api/orders` | Đã đăng nhập | Quản lý: tất cả đơn; khách: đơn của mình |
| GET | `/api/orders/lookup?code=&phone=` | Công khai | Tra cứu đơn (phải đúng SĐT) |
| GET | `/api/orders/:id` | Công khai | Xem một đơn (trang "Đặt hàng thành công") |
| POST | `/api/orders/:id/cancel` | Quản lý / khách sở hữu đơn | Hủy đơn đang chờ duyệt (giao dịch, hoàn kho nếu cần) |
| POST | `/api/orders/:id/approve`, `/deliver` | Quản lý | Duyệt (trừ kho) / đã giao — mỗi thao tác là một giao dịch |
| PATCH | `/api/orders/:id` | Quản lý (khách: chỉ `emailSent`) | Sửa trạng thái thanh toán / đánh dấu đã gửi email |
| GET | `/api/coupons/check?code=` | Công khai | Kiểm tra một mã giảm giá |
| GET, POST, PATCH, DELETE | `/api/coupons`, `/api/coupons/:id` | Quản lý | Quản lý mã giảm giá |
| GET, PATCH | `/api/settings` | Công khai / Quản lý | Xem / sửa nội dung trang |
| GET, PUT, DELETE | `/api/wishlist`, `/api/wishlist/:productId` | Đã đăng nhập | Xem / thêm / bỏ sản phẩm yêu thích |
| GET, PATCH | `/api/users`, `/api/users/:id` | Quản lý | Danh sách tài khoản, cấp / gỡ quyền quản lý |

Lỗi trả về dạng `{ "error": "thông báo tiếng Việt" }` với mã HTTP 400 (dữ liệu sai), 401 (chưa đăng nhập / token
hết hạn), 403 (không đủ quyền), 404 (không tìm thấy), 409 (trùng / hết hàng / giá đã đổi).

**Hiệu ứng banner:** nếu Windows tắt *Cài đặt → Trợ năng → Hiệu ứng hình ảnh → Hiệu ứng hoạt ảnh*, trình duyệt báo
"giảm chuyển động" và web chỉ giữ hiệu ứng nhẹ (đổi chữ, lấp lánh, vệt sáng). Bật lại để thấy đầy đủ.

## Nguồn dữ liệu
100 sản phẩm thuộc 9 danh mục (serum, kem dưỡng, sữa rửa mặt, chống nắng, mặt nạ, toner, tẩy trang, son môi, trang điểm)
trong `database/seed.json` (nạp vào bảng `products`):
- Sản phẩm 1–30: từ [Pharmacity](https://www.pharmacity.vn).
- Sản phẩm 31–100: từ [Thế Giới Skinfood](https://thegioiskinfood.com) (tên, thương hiệu, giá, mô tả chi tiết gồm
  thành phần, công dụng, cách dùng, bảo quản; ảnh). Với son môi, tên và giá ứng với đúng màu trên ảnh.

Mỗi sản phẩm có `sourceUrl` (trang gốc) và `sourceName` (tên nhà bán), trang chi tiết hiện link tham khảo. Ảnh chọn loại
nền đồng màu (không chữ quảng cáo), căn về khung 800×800. Mô tả đã bỏ phần quảng cáo của nhà bán.
Giá bán và giá gốc (`originalPrice`, dùng hiển thị % giảm) lấy tại thời điểm thu thập (11/2026), có thể thay đổi. Hình ảnh thuộc bản quyền thương hiệu/nhà bán lẻ,
chỉ dùng cho mục đích học tập. Tồn kho, lượt bán và đánh giá là dữ liệu của cửa hàng demo (ban đầu chưa có đánh giá/lượt bán).

## Công nghệ sử dụng
- **Frontend:** HTML5, CSS3, JavaScript ES6+ (SPA, ES modules)
- **Backend / RESTful API:** Node.js, Express 5, JWT (jsonwebtoken)
- **CSDL:** MySQL / MariaDB (XAMPP), thư viện mysql2
- **Trình duyệt:** LocalStorage (giỏ hàng, yêu thích, phiên đăng nhập)
- **Kiểm thử:** node:test (đơn vị + API trên MySQL)
- **Version Control:** Git, GitHub

## Cấu trúc thư mục

```
PTUDHDV/
├── server/                      # Backend Node.js + Express (npm start)
│   ├── index.js                 # Khởi động server, kiểm tra kết nối MySQL
│   ├── app.js                   # Ghép các route /api/..., phục vụ thư mục src, xử lý lỗi
│   ├── db.js                    # Kết nối MySQL, chuyển dòng dữ liệu <-> JSON
│   ├── auth.js                  # Băm mật khẩu, token JWT, phân quyền, xác minh Google
│   ├── init-db.js               # npm run db:init: tạo CSDL, bảng, nạp dữ liệu mẫu
│   └── routes/                  # auth.js (tài khoản), products.js (sản phẩm, đánh giá),
│                                # orders.js (đơn hàng), shop.js (mã giảm giá, nội dung trang)
├── database/
│   ├── schema.sql               # Lệnh tạo 8 bảng (có thể import bằng phpMyAdmin)
│   └── seed.json                # Dữ liệu mẫu ban đầu
├── src/                         # Giao diện web (server phục vụ thư mục này)
│   ├── index.html               # Khung trang: header, thanh danh mục, footer
│   ├── css/style.css            # Giao diện
│   ├── assets/images/           # Ảnh sản phẩm 800×800
│   └── js/
│       ├── main.js              # Điều hướng (SPA) và các trang phía khách
│       ├── components.js        # HTML các trang / thành phần giao diện
│       ├── admin.js             # Trang quản lý
│       ├── api.js               # Gọi RESTful API (kèm token), API đơn vị hành chính, Apps Script (email, chatbot)
│       ├── auth.js              # Phiên đăng nhập (thông tin + token) phía trình duyệt
│       ├── chat.js              # Khung chat "Tư vấn AI"
│       ├── cart.js              # Giỏ hàng (localStorage)
│       ├── wishlist.js          # Yêu thích (localStorage)
│       ├── pricing.js           # Tính tiền: mã giảm giá, phí ship
│       ├── config.js            # Cấu hình chung
│       └── config.local.example.js   # Mẫu thông tin riêng (ngân hàng, email) → chép thành config.local.js
├── setup/email-script/          # Script Google Apps Script (gửi email + chatbot Gemini) và hướng dẫn triển khai
├── setup/windows/               # Bấm đúp để chạy không cần terminal: mo-web.vbs, tat-web.vbs, tao-bieu-tuong.vbs, icon
├── tests/                       # Kiểm tra tự động (npm test)
├── .env.example                 # Mẫu cấu hình server (MySQL, JWT_SECRET, GOOGLE_CLIENT_ID) → chép thành .env
├── package.json                 # Lệnh npm start / npm run db:init / npm test
└── README.md
```

## Cấu hình chi tiết

### Cấu hình thanh toán chuyển khoản (miễn phí)
Dùng **VietQR Quick Link** (`img.vietqr.io`): ảnh QR chuẩn NAPAS 247 tạo trực tiếp từ URL, **không cần đăng ký,
không cần API key, không mất phí**. Khách quét bằng app của bất kỳ ngân hàng nào; nhận tiền vào tài khoản cá nhân
không mất phí, và hầu hết ngân hàng (MB, Vietcombank, Techcombank, ACB, VPBank, TPBank...) miễn phí chuyển khoản qua app.
Không dùng cổng thanh toán (VNPay, MoMo...) hay dịch vụ tự xác nhận (SePay, Casso...) vì các dịch vụ này cần đăng ký
doanh nghiệp/thu phí hoặc cần server backend HTTPS nhận webhook.

Thông tin riêng (tài khoản ngân hàng, URL script email) để trong `src/js/config.local.js` — file này nằm trong
`.gitignore` nên **không bị đưa lên GitHub**. Sao chép `src/js/config.local.example.js` thành `config.local.js`
rồi điền tài khoản nhận tiền:
```js
bank: { bankId: 'MB', bankName: 'MB Bank (Quân Đội)', accountNo: '0123456789', accountName: 'NGUYEN VAN A' },
```
`bankId` là mã ngân hàng theo VietQR (MB, VCB, TCB, ACB, BIDV, ICB...). Khi để trống, lựa chọn
"Chuyển khoản ngân hàng" bị khóa. Sau khi đặt hàng, trang xác nhận hiện mã VietQR đã điền sẵn số tiền
và nội dung `CS<mã đơn>` (có nút sao chép số tài khoản, số tiền, nội dung). Quản lý đối soát tiền về
rồi duyệt đơn trong Trang quản lý.

### Cấu hình gửi email xác nhận về Gmail (Google Apps Script – miễn phí)
Email gửi bằng chính Gmail của cửa hàng qua Google Apps Script: miễn phí, không qua dịch vụ trung gian,
khách nhận email xác nhận và cửa hàng nhận bản sao báo đơn mới (giới hạn 100 người nhận/ngày với Gmail thường).

Hướng dẫn triển khai từng bước: [setup/email-script/README.md](setup/email-script/README.md).
Lấy được URL Web app thì điền vào `emailScriptUrl` trong `src/js/config.local.js` (file riêng, không lên GitHub).
Mỗi lần sửa `setup/email-script/Code.gs` cần dán lại vào Apps Script và **Triển khai → Quản lý bản triển khai →
Phiên bản mới** (URL giữ nguyên) thì thay đổi mới có hiệu lực.

Khi để trống, đơn hàng vẫn tạo bình thường nhưng không gửi email.

### Cấu hình chatbot tư vấn AI (Gemini API – miễn phí)
Chatbot dùng chung Web app Apps Script với email (cần làm phần email ở trên trước):
1. Vào https://aistudio.google.com/apikey → **Create API key** → copy key (gói miễn phí, không cần thẻ).
2. Mở dự án Apps Script → **Cài đặt dự án** (bánh răng) → **Thuộc tính tập lệnh** (Script Properties) →
   **Thêm thuộc tính**: tên `GEMINI_API_KEY`, giá trị là key vừa copy → Lưu.
3. Dán lại `setup/email-script/Code.gs` mới nhất → **Triển khai → Quản lý bản triển khai → Phiên bản mới**.
   Google hỏi cấp thêm quyền "kết nối tới dịch vụ bên ngoài" (để gọi Gemini) → cho phép.
4. Mở URL Web app trên trình duyệt, thấy `"chatbot": true` là xong. Nút **Tư vấn AI** hiện khi đã có `emailScriptUrl`.

Model mặc định `gemini-flash-latest` (đổi ở hằng `GEMINI_MODEL` trong `Code.gs`). Gói miễn phí giới hạn số lượt
gọi mỗi phút/ngày; script tự giới hạn 10 câu hỏi/phút và báo "Trợ lý đang bận" khi quá tải.

### Cấu hình đăng nhập bằng Google (miễn phí)
1. Vào https://console.cloud.google.com → tạo dự án (hoặc chọn dự án có sẵn).
2. **APIs & Services → OAuth consent screen** (Google Auth Platform): chọn **External**, điền tên ứng dụng và email.
3. **Credentials → Create credentials → OAuth client ID** → loại **Web application** →
   **Authorized JavaScript origins** thêm `http://localhost:3000` (và `http://localhost` theo hướng dẫn của Google) → Create.
4. Copy **Client ID** dạng `1234-abc.apps.googleusercontent.com`, dán vào `GOOGLE_CLIENT_ID=` trong file `.env`,
   rồi khởi động lại server (Tắt rồi mở lại biểu tượng Cosmetics Store, hoặc `npm start`). Server dùng Client ID này
   để xác minh token Google và gửi cho trình duyệt.
5. **Audience → Utilisateurs tests / Test users → Add users**: thêm email Google của những người được đăng nhập
   (tối đa 100). Ứng dụng ở chế độ **Thử nghiệm (Testing)** nên email ngoài danh sách bị Google chặn.

Muốn **mọi** tài khoản Google đăng nhập được thì phải **Publish app** (chuyển sang Production). Google yêu cầu trang chủ
và trang Chính sách quyền riêng tư nằm trên một **tên miền thật** đã khai báo ở Branding → Authorized domains
(không dùng được `localhost`), nên chỉ làm được khi web đã đưa lên mạng có tên miền. Web chỉ xin quyền cơ bản
(tên, email, ảnh) nên khi xuất bản không cần Google xét duyệt.

Dự án hiện tại: Google Cloud project **Cosmetics Store**, client **Cosmetics Store Web**, nguồn được phép
`http://localhost:3000` và `http://localhost`.

Mở `http://localhost:3000/#/dang-nhap` sẽ thấy nút **Đăng nhập với Google** (phải mở bằng `localhost:3000`,
không dùng `127.0.0.1` vì không nằm trong danh sách origin đã khai báo).

## Kế hoạch thực hiện

| Tuần | Thời gian | Nội dung |
|------|-----------|----------|
| 1 | 03/11-09/11 | Tìm hiểu đề tài, viết đề cương |
| 2 | 17/11-23/11 | Nghiên cứu SPA, thiết kế giao diện, setup API |
| 3 | 01/12-07/12 | Code hiển thị sản phẩm, tìm kiếm, lọc |
| 4 | 15/12-21/12 | Code giỏ hàng, đặt hàng, đánh giá |
| 5 | 29/12-04/01 | Hoàn thiện, kiểm thử, viết báo cáo |

## Tiến độ hiện tại
✅ Đã hoàn thành các chức năng chính (xem mục [Mô tả](#mô-tả)); đang kiểm thử và viết báo cáo.
## Liên hệ
- **Email:** ledanghuy@student.tvu.edu.vn
- **GitHub:** https://github.com/ledanghuyf/PTUDHDV

---
*Cập nhật lần cuối: 07/12/2026*
