# CamScan Connect Protocol v1

Giao thức truyền tài liệu 2 chiều qua mạng LAN / Wi-Fi / Hotspot giữa **CAMSCAN (Android)** và **PC-Tool-Rust (Windows)**. Không dùng Internet, không tài khoản, không máy chủ trung gian.

## Mô hình
- **PC-Tool-Rust** đóng vai trò LAN server (chỉ bật khi người dùng chủ động nhấn **Bật kết nối điện thoại**). Cổng mặc định: `53318`.
- **CAMSCAN (Android)** đóng vai trò client: quét mã QR (hoặc nhập IP/Cổng/PIN) để ghép nối, gửi file lên PC và tải file từ hàng đợi của PC xuống.
- Cả hai đầu chỉ cho phép địa chỉ IPv4 mạng nội bộ (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, và `127.0.0.1` cho kiểm thử).

## Mã QR ghép nối (JSON)
```json
{
  "app": "camscan-connect",
  "v": 1,
  "ip": "192.168.1.20",
  "port": 53318,
  "name": "DESKTOP-PC",
  "pin": "482913"
}
```

## Endpoints HTTP/1.1
Mọi endpoint trừ `/api/v1/status` và `/api/v1/pair` yêu cầu header `Authorization: Bearer <token>`.

1. `GET /api/v1/status`
   - Trả về `200 OK`: `{"app":"camscan-connect","v":1,"pcName":"...","ready":true}`
2. `POST /api/v1/pair`
   - Body JSON: `{"deviceId":"...","deviceName":"...","pin":"482913"}`
   - Giới hạn tối đa 5 lần nhập sai PIN (sau đó khóa tạm đến khi PC tạo PIN mới).
   - Trả về `200 OK`: `{"token":"<64-hex>","pcName":"...","v":1}`
3. `POST /api/v1/upload`
   - Headers: `Authorization: Bearer <token>`, `Content-Length: <bytes>`, `X-File-Name: <percent-encoded-utf8>`, `X-File-Sha256: <64-hex>`, `X-File-Mime: <mime>`
   - Body: luồng byte thô của tệp (streaming 64 KB, tối đa 250 MB).
   - PC từ chối phần mở rộng thực thi (`.exe`, `.bat`, `.cmd`, `.ps1`, `.vbs`, `.msi`, `.scr`, `.com`, `.lnk`, `.js`, `.hta`), chống path traversal, ghi file `.tmp`, đối chiếu SHA-256 rồi rename nguyên tử sang tên không trùng.
   - Trả về `200 OK`: `{"savedName":"...","size":12345,"sha256":"..."}`
4. `GET /api/v1/outbox`
   - Trả về `200 OK`: `{"items":[{"id":"...","name":"...","size":12345,"mime":"application/pdf","sha256":"...","createdAt":1735000000}]}`
5. `GET /api/v1/download/<id>`
   - Trả về `200 OK` với headers `Content-Length`, `X-File-Name`, `X-File-Sha256`, `Content-Type` và luồng byte tệp.
6. `POST /api/v1/outbox/<id>/ack`
   - Đánh dấu tệp đã được điện thoại tải thành công.

## Lưu ý bảo mật v1 → v1.1
- v1 chạy thuần không thêm crate ngoài trên PC-Tool-Rust (tuân thủ quy tắc repo PC-Tool-Rust): chỉ hoạt động trong LAN riêng/hotspot, dùng PIN 6 số hết hạn/giới hạn thử + Bearer token 256-bit so sánh hằng thời gian + kiểm tra SHA-256 mọi tệp.
- Khi người dùng duyệt thêm crate `rustls` + `rcgen` cho PC-Tool-Rust ở bước nâng cấp v1.1, tầng truyền tải sẽ nâng lên HTTPS + pin chứng chỉ qua QR mà giữ nguyên toàn bộ hợp đồng API trên.
