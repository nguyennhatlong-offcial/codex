# Triển khai frontend và backend cho Tổ 2

Khi dùng Render và Supabase, làm theo RENDER-SUPABASE.md trong gói, dùng npm ci để cài phụ thuộc PostgreSQL và npm start để chạy. Hướng dẫn bên dưới dành cho chế độ cục bộ dùng tệp JSON khi không đặt DATABASE_URL.

Frontend là phần giao diện tĩnh. Backend xử lý đăng nhập, phân quyền, lưu điểm và gửi thông báo thời gian thực. Hai phần dùng chung các hàm tính điểm nhưng triển khai độc lập.

## Chạy thử trên máy

Yêu cầu Node.js 20.10 trở lên và Python 3 nếu dùng lệnh phục vụ frontend dưới đây.

Mở terminal thứ nhất trong backend rồi chạy trên Linux/macOS:

```sh
API_ONLY=1 FRONTEND_ORIGINS=http://localhost:8080 PORT=3000 node server.cjs --host
```

Trên PowerShell:

```powershell
$env:API_ONLY="1"
$env:FRONTEND_ORIGINS="http://localhost:8080"
$env:PORT="3000"
node server.cjs --host
```

Sửa frontend/js/config.js thành:

```js
window.SO_THI_DUA_CONFIG = { apiBase: "http://localhost:3000" };
```

Mở terminal thứ hai trong frontend rồi chạy:

```sh
python3 -m http.server 8080
```

Trên Windows có thể dùng `py -m http.server 8080`. Mở http://localhost:8080, không mở index.html trực tiếp vì chế độ tệp HTML dùng dữ liệu riêng trong trình duyệt.

## Đưa lên Meowlix và hosting frontend

1. Sao lưu private trên server đang dùng, rồi Stop server.
2. Đặt nội dung backend ở thư mục chạy của Meowlix. Giữ nguyên private và initial-admin.cjs hiện có. Các hàm trong backend/public/js là phần bắt buộc cho máy chủ, giữ chúng cùng server.cjs.
3. Main file là server.cjs. Nếu panel cho đặt biến môi trường, đặt API_ONLY=1, FRONTEND_ORIGINS=https://ten-mien-frontend.example và PORT bằng đúng cổng được cấp. Địa chỉ trong FRONTEND_ORIGINS phải chính xác cả https và cổng, không có dấu / ở cuối. Nhiều địa chỉ ngăn bằng dấu phẩy.
4. Nếu panel chỉ cho sửa Additional Arguments, nhập `--host --api-only --port=12345 --frontend-origin=https://ten-mien-frontend.example`. Thay 12345 bằng cổng thực được cấp và thay domain bằng địa chỉ frontend. Nếu panel đã có biến PORT thì biến đó được ưu tiên.
5. Khởi động backend. Cấp một địa chỉ HTTPS cho backend qua tính năng domain/reverse proxy của nhà cung cấp. Nếu nhà cung cấp chỉ cấp IP và cổng HTTP, cần bổ sung proxy HTTPS để frontend HTTPS kết nối được.
6. Đặt apiBase trong frontend/js/config.js thành địa chỉ HTTPS thực của backend, ví dụ https://api.example.com. Đây là cấu hình công khai, không chứa mật khẩu.
7. Upload toàn bộ nội dung frontend lên hosting web tĩnh. Địa chỉ hosting phải trùng FRONTEND_ORIGINS. Nếu hosting cấu hình Content-Security-Policy, thêm địa chỉ backend vào connect-src.
8. Mở frontend, đăng nhập Admin bằng tài khoản đang dùng, tạo Staff và ghi thử lỗi. Mở thêm cửa sổ ẩn danh để kiểm tra Viewer nhận điểm mới ngay.

## Cập nhật thời gian thực

Backend gửi sự kiện qua GET /events sau khi lưu. Frontend nhận sự kiện rồi gọi POST /api lấy dữ liệu đúng quyền. Sự kiện không chứa điểm hoặc thông tin tài khoản. Trình duyệt tự kết nối lại và có kiểm tra dự phòng mỗi 10 giây. Khi đang nhập trong hộp thoại, cập nhật hiển thị sau khi đóng hộp thoại.

Nếu dùng Nginx trước backend, thêm vào server HTTPS của API:

```nginx
location /events {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 90s;
}
location /api {
    proxy_pass http://127.0.0.1:3000;
    proxy_set_header Host $host;
}
```

Đổi 3000 thành cổng nội bộ đang dùng. Chạy một tiến trình backend với ổ đĩa lưu bền vững. private/class.json chứa điểm và tài khoản, cần giữ khi cập nhật. Gói tải xuống không chứa dữ liệu server hiện tại. Bản cài mới tạo 9 thành viên mẫu của Tổ 2.

Frontend chỉ tải mã giao diện. Việc đổi mật khẩu, tạo tài khoản và ghi điểm do backend kiểm tra. Mỗi lần backend khởi động lại cần đăng nhập lại.
