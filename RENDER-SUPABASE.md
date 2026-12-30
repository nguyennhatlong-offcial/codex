# Render + Cloudflare Pages + Supabase

## Render

Đưa nội dung backend trong gói mới lên repository GitHub riêng tư, thay mã backend cũ. Không đưa private, .env hoặc DATABASE_URL lên GitHub.

Root Directory là backend nếu repository có cả frontend và backend. Nếu nội dung backend ở gốc repository thì để trống.

Build Command: `npm ci`

Start Command: `npm start`

Health Check Path: `/health`

Biến môi trường:

| Tên | Giá trị |
| --- | --- |
| NODE_VERSION | 22 |
| DATABASE_URL | Chuỗi PostgreSQL Session pooler từ Supabase, đã điền mật khẩu |
| REQUIRE_DATABASE | 1 |
| FRONTEND_ORIGINS | Địa chỉ Cloudflare thực, ví dụ https://thi-dua-to-2.pages.dev, không có dấu / cuối |

Render tự cấp PORT. Không cần đặt PORT thủ công. Mật khẩu có ký tự đặc biệt trong URI phải được mã hóa URL, ví dụ @ thành %40 và # thành %23. Không mã hóa toàn bộ URI. Không đưa URI này vào frontend.

Bấm Deploy. Khi kết nối thành công, Logs có dòng `Đã kết nối PostgreSQL. Dữ liệu lưu trong Supabase.`. Máy chủ tự tạo schema thidua_private và bảng class_store. Không cần chạy SQL thủ công hay bật Supabase Realtime. Dữ liệu tài khoản và thi đua nằm trong một hàng JSONB để giữ nguyên mã thành viên và định dạng sao lưu cũ. Schema này không nằm trong Data API mặc định. Có thể xem trong SQL Editor bằng truy vấn `select updated_at from thidua_private.class_store;`.

Nếu gặp lỗi chứng chỉ SSL, tải CA certificate của project Supabase và đặt nội dung PEM vào DATABASE_CA_CERT trên Render. Không tắt kiểm tra chứng chỉ. Nếu gặp lỗi xác thực, kiểm tra username, mật khẩu, hostname và cổng trong chuỗi Session pooler. Không chia sẻ chuỗi chứa mật khẩu trong ảnh log.

## Cloudflare Pages

Sửa frontend/js/config.js thành địa chỉ Render thực:

```js
window.SO_THI_DUA_CONFIG = { apiBase: "https://ten-backend.onrender.com" };
```

Upload nội dung frontend lên Cloudflare Pages. index.html phải ở gốc. Dùng địa chỉ Pages chính thức của project trong FRONTEND_ORIGINS. Nếu thêm tên miền riêng, thêm origin đó vào biến, ngăn cách bằng dấu phẩy. Sau khi đổi biến, triển khai lại Render.

## Dữ liệu cũ

Supabase đã có dữ liệu sẽ được giữ nguyên khi deploy lại. Khi khởi tạo kho mới, backend dùng private/class.json nếu tệp này được chuyển tới bằng phương thức riêng tư, nếu không sẽ tạo dữ liệu mẫu Tổ 2 và tài khoản Admin mặc định. Khi cần chuyển điểm cũ qua GitHub/Render, hãy xuất JSON trên web cũ rồi đăng nhập Admin trên web mới để nhập JSON. Bản xuất này chứa điểm và thành viên, không gồm tài khoản Staff. Tạo lại Staff qua Phân quyền và đổi mật khẩu Admin sau khi khởi tạo. Không tải tệp dữ liệu lớp lên repository công khai.

## Thời gian thực

Chạy một instance Render. Sau khi giao dịch PostgreSQL lưu thành công, Render gửi sự kiện SSE qua /events. Frontend tự lấy dữ liệu mới theo quyền của tài khoản. Khi đang nhập hộp thoại, cập nhật hiển thị sau khi đóng. Khi mạng gián đoạn, trình duyệt tự kết nối lại và kiểm tra dự phòng mỗi 10 giây. Kết nối SSE có heartbeat 20 giây.

Render Free có thể ngủ, khiến lần mở lại chậm. Dữ liệu đã lưu vẫn ở Supabase. Khi backend khởi động lại, các phiên Admin/Staff cần đăng nhập lại.

Kiểm tra bằng cách mở hai cửa sổ, ghi điểm ở cửa sổ Admin, xem cửa sổ Viewer tự cập nhật. Khởi động lại Render và kiểm tra điểm vẫn còn. Không cần kết nối Supabase trực tiếp từ trình duyệt.
