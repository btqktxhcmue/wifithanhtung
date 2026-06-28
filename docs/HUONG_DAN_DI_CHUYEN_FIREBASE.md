# HƯỚNG DẪN DI CHUYỂN DỰ ÁN FIREBASE THỦ CÔNG

Tài liệu này hướng dẫn bạn cách chuyển đổi toàn bộ hệ thống sang một dự án Firebase mới mà không làm gián đoạn tính năng.

---

## BƯỚC 1: CẬP NHẬT MÃ NGUỒN (CODE)

Mở tệp `src/firebase/config.ts` và thay thế thông tin cấu hình từ dự án mới.

```ts
const firebaseConfig = {
  apiKey: "LẤY_TỪ_FIREBASE_CONSOLE",
  authDomain: "PROJECT_ID.firebaseapp.com",
  projectId: "PROJECT_ID",
  storageBucket: "PROJECT_ID.firebasestorage.app",
  messagingSenderId: "SỐ_SENDER_ID",
  appId: "1:SỐ_ID_WEB_APP"
};
```

---

## BƯỚC 2: CẤU HÌNH FIREBASE CONSOLE (TRÊN WEB)

Truy cập [Firebase Console](https://console.firebase.google.com/) của dự án mới và thực hiện:

### 1. Authentication
*   Vào mục **Build > Authentication**.
*   Nhấn **Get Started**.
*   Vào tab **Sign-in method**, chọn **Email/Password** và bật (Enable).

### 2. Cloud Firestore
*   Vào mục **Build > Firestore Database**.
*   Nhấn **Create database**.
*   Chọn vị trí (Location) gần nhất (ví dụ: `asia-southeast1` cho Việt Nam).
*   Chọn **Production Mode**.
*   **Security Rules**: Mở tệp `firestore.rules` trong máy tính của bạn, sao chép toàn bộ nội dung và dán vào tab **Rules** trên Console, sau đó nhấn **Publish**.

### 3. Thiết lập chỉ mục (Firestore Indexes) - CỰC KỲ QUAN TRỌNG
Hệ thống sử dụng `collectionGroup` để tìm kiếm dữ liệu xuyên suốt các admin. Bạn cần tạo thủ công các chỉ mục này:
*   Vào tab **Indexes** trong Firestore.
*   Nhấn **Add Index**.
*   **Chỉ mục 1 (Dành cho trang chủ hiển thị khách mới):**
    *   Collection ID: `hotspot_users`
    *   Fields: 
        *   `status` (Ascending)
        *   `createdAt` (Descending)
    *   Query scope: **Collection Group**.
*   **Chỉ mục 2 (Dành cho thống kê doanh thu):**
    *   Collection ID: `transactions`
    *   Fields: 
        *   `createdAt` (Descending)
    *   Query scope: **Collection Group**.

---

## BƯỚC 3: KHỞI TẠO DỮ LIỆU QUẢN TRỊ VIÊN

Vì dự án mới chưa có dữ liệu, bạn cần tạo "Admin gốc":

1.  Vào mục **Authentication**, nhấn **Add user**. Tạo 1 Email/Mật khẩu (ví dụ: `admin@gmail.com`).
2.  Sao chép **User UID** của tài khoản vừa tạo.
3.  Vào **Firestore Database**:
    *   Tạo Collection: `admins`
    *   Document ID: (Dán cái **User UID** vào đây)
    *   Thêm các trường (Fields):
        *   `email`: string (Email bạn vừa tạo)
        *   `role`: string (`admin` hoặc `superadmin`)
        *   `displayName`: string (Tên của bạn)

4.  Khởi tạo tên Site (Để trang chủ không bị lỗi):
    *   Tạo Document tại: `admins/{UID_CỦA_BẠN}/settings/system`
    *   Thêm trường: `siteName`: string (Ví dụ: "Long Nhi Wifi")

---

## BƯỚC 4: KIỂM TRA

*   Lưu lại toàn bộ mã nguồn.
*   Chạy ứng dụng và đăng nhập bằng tài khoản admin mới tạo.
*   Vào Dashboard để cấu hình lại Router MikroTik và Thông tin thanh toán (vì dữ liệu cũ không tự chuyển sang).

---
*Chúc bạn di chuyển thành công!*