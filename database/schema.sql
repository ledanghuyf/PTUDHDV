-- =====================================================================
-- CSDL website bán mỹ phẩm (MySQL / MariaDB - XAMPP)
-- Tạo bảng: npm run db:init  (hoặc import file này trong phpMyAdmin rồi chạy npm run db:init để nạp dữ liệu mẫu)
-- Tên cột trùng tên trường trong API (camelCase) để server trả JSON đúng định dạng web đang dùng.
-- =====================================================================

CREATE TABLE IF NOT EXISTS users (
    id            VARCHAR(32)  NOT NULL PRIMARY KEY,
    username      VARCHAR(50)  NULL UNIQUE,
    name          VARCHAR(80)  NOT NULL,
    email         VARCHAR(100) NULL UNIQUE,
    phone         VARCHAR(15)  NULL UNIQUE,
    role          ENUM('customer', 'manager') NOT NULL DEFAULT 'customer',
    salt          CHAR(32)     NULL,           -- muối PBKDF2 (hex)
    passwordHash  CHAR(64)     NULL,           -- PBKDF2-SHA256, NULL nếu tài khoản chỉ đăng nhập bằng Google
    googleId      VARCHAR(64)  NULL UNIQUE,
    createdAt     DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS products (
    id                INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name              VARCHAR(200) NOT NULL,
    brand             VARCHAR(80)  NOT NULL,
    category          VARCHAR(40)  NOT NULL,
    price             INT UNSIGNED NOT NULL,
    originalPrice     INT UNSIGNED NULL,       -- giá gốc (gạch ngang) khi đang giảm giá
    stock             INT          NOT NULL DEFAULT 0,
    soldCount         INT          NOT NULL DEFAULT 0,
    featured          TINYINT(1)   NOT NULL DEFAULT 0,
    image             VARCHAR(500) NOT NULL,
    description_short TEXT         NULL,
    description_long  MEDIUMTEXT   NULL,
    sourceName        VARCHAR(100) NULL,
    sourceUrl         VARCHAR(500) NULL,
    imageSource       VARCHAR(500) NULL,
    INDEX idx_products_category (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reviews (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    productId  INT UNSIGNED NOT NULL,
    userId     VARCHAR(32)  NULL,
    author     VARCHAR(80)  NOT NULL,
    rating     TINYINT      NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    TEXT         NOT NULL,
    timestamp  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    CONSTRAINT fk_reviews_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE,
    CONSTRAINT fk_reviews_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
    id           VARCHAR(32)  NOT NULL PRIMARY KEY,
    code         VARCHAR(30)  NOT NULL UNIQUE,
    type         ENUM('percent', 'fixed', 'freeship') NOT NULL,
    value        INT UNSIGNED NOT NULL DEFAULT 0,
    maxDiscount  INT UNSIGNED NULL,
    minOrder     INT UNSIGNED NOT NULL DEFAULT 0,
    expiresAt    DATETIME(3)  NULL,
    active       TINYINT(1)   NOT NULL DEFAULT 1,
    description  VARCHAR(200) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
    id             VARCHAR(32)  NOT NULL PRIMARY KEY,
    code           VARCHAR(16)  NULL UNIQUE,   -- mã đơn khách thấy, dùng làm nội dung chuyển khoản
    userId         VARCHAR(32)  NULL,          -- NULL = khách vãng lai
    customerName   VARCHAR(80)  NOT NULL,
    customerPhone  VARCHAR(15)  NOT NULL,
    customerEmail  VARCHAR(100) NULL,
    address        VARCHAR(300) NOT NULL,
    addressDetail  JSON         NULL,          -- { line, wardCode, wardName, provinceCode, provinceName }
    note           VARCHAR(300) NULL,
    subtotal       INT UNSIGNED NOT NULL DEFAULT 0,
    discount       INT UNSIGNED NOT NULL DEFAULT 0,
    couponCode     VARCHAR(30)  NULL,          -- không dùng khóa ngoại: mã có thể bị xóa sau khi đặt
    shippingFee    INT UNSIGNED NOT NULL DEFAULT 0,
    totalAmount    INT UNSIGNED NOT NULL,
    paymentMethod  ENUM('cod', 'bank') NOT NULL DEFAULT 'cod',
    paymentStatus  VARCHAR(30)  NOT NULL DEFAULT 'Chưa thanh toán',
    status         VARCHAR(30)  NOT NULL DEFAULT 'Chờ duyệt',
    stockApplied   TINYINT(1)   NULL,          -- 0 = chưa trừ kho (trừ khi duyệt); NULL = đơn trừ kho lúc đặt
    emailSent      TINYINT(1)   NOT NULL DEFAULT 0,
    timestamp      DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    approvedAt     DATETIME(3)  NULL,
    cancelledAt    DATETIME(3)  NULL,
    deliveredAt    DATETIME(3)  NULL,
    CONSTRAINT fk_orders_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_orders_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    orderId    VARCHAR(32)  NOT NULL,
    productId  INT UNSIGNED NULL,              -- NULL nếu sản phẩm đã bị xóa; vẫn giữ tên + giá lúc mua
    name       VARCHAR(200) NOT NULL,
    price      INT UNSIGNED NOT NULL,
    quantity   INT UNSIGNED NOT NULL,
    CONSTRAINT fk_items_order FOREIGN KEY (orderId) REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_items_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Sản phẩm yêu thích của từng tài khoản
CREATE TABLE IF NOT EXISTS wishlists (
    userId     VARCHAR(32)  NOT NULL,
    productId  INT UNSIGNED NOT NULL,
    createdAt  DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (userId, productId),
    CONSTRAINT fk_wish_user FOREIGN KEY (userId) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_wish_product FOREIGN KEY (productId) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Nội dung trang do Quản lý chỉnh (thanh thông báo, banner, phí ship...): mỗi dòng một khóa, giá trị dạng JSON
CREATE TABLE IF NOT EXISTS settings (
    name   VARCHAR(50) NOT NULL PRIMARY KEY,
    value  TEXT        NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
