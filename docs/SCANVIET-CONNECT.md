# Scan Việt Connect — kế hoạch tích hợp PC Tool Rust

Ngày: 24/12/2026. Trạng thái: thiết kế, chưa triển khai hoặc kiểm thử truyền tệp. Không sửa PC Tool Rust cho đến giai đoạn tích hợp được duyệt.

## Mục tiêu
- Trao đổi tài liệu trực tiếp giữa Scan Việt (Android, iOS/iPadOS) và PC Tool Rust (Windows).
- Cả hai chạy trong cùng mạng Wi-Fi/LAN hoặc hotspot; không tài khoản, không Internet, không máy chủ trung gian, không upload cloud.
- Truyền PDF, JPG, PNG, DOCX; tệp không hỗ trợ xem/chỉnh sửa được lưu nguyên dạng, không giả vờ chuyển thành ảnh. Phase 1 tập trung PDF/JPG/PNG.
- Giữ nguyên byte, tên tệp an toàn, tiến độ, hủy, báo lỗi, thử lại. Không xóa ảnh gốc.

## Luồng dùng
- PC Tool: mục **Kết nối điện thoại**, bật nhận tệp, sinh QR ghép nối, danh sách máy tin cậy, thư mục nhận, lịch sử, gửi tệp.
- Scan Việt: mục **Kết nối máy tính**, chọn thiết bị hoặc quét QR, gửi tài liệu đang mở hoặc tài liệu được chọn, nhận tệp vào hộp thư tài liệu.
- PC có thể gọi công cụ PDF/ảnh đã có sau khi người dùng chọn; không tự chạy tệp hoặc xử lý phá hủy.
- Hai app phải chạy; iOS nhận và gửi ở foreground trong phiên đầu, không hứa nhận ngầm khi app bị đóng.
- Nếu discovery bị chặn, nhập IP/cổng hoặc QR trực tiếp. Nếu mạng guest cấm giao tiếp nội bộ, hướng dẫn dùng cùng mạng riêng/hotspot; không tự mở router hay tắt firewall.

## Phương án kỹ thuật cần kiểm chứng
Tham khảo [LocalSend protocol](https://github.com/localsend/protocol) (theo tài liệu v2.2), [LocalSend](https://github.com/localsend/localsend) để tránh tự thiết kế wire protocol thiếu chuẩn. Kiểm tra giấy phép mã nguồn/phần phụ thuộc và mức tương thích phiên bản trước khi tái sử dụng; ưu tiên thư viện có sẵn phù hợp Rust/React Native, không nhúng nguyên ứng dụng Flutter. Nếu không có thư viện đáp ứng, xây module nhỏ theo đặc tả đã kiểm toán. Không khẳng định tương thích LocalSend cho tới khi kiểm thử liên thông.

Phương án ưu tiên MVP: PC là endpoint LAN trong thời gian bật kết nối, điện thoại chủ động khởi tạo phiên HTTPS; PC gửi qua hàng đợi và điện thoại tải xuống sau xác nhận, cả hai chiều đều hoạt động mà không cần dịch vụ nền trên mobile. Discovery mDNS/UDP hoặc QR/IP, các tùy chọn theo kết quả thử nghiệm. Có thể chọn LocalSend tương thích trực tiếp nếu việc thử nghiệm cho thấy thích hợp; nếu không, phiên bản protocol riêng có namespace rõ và không giả nhận tương thích.

- PC Rust: khảo sát cấu trúc repo thật, cân nhắc tokio/axum/hyper/rustls nếu tương thích stack hiện hành. Gắn module và UI theo cấu trúc hiện có, không thay đổi tính năng PC Tool khác.
- Mobile: module native hoặc thư viện HTTP/TLS hỗ trợ streaming tệp và pin certificate; không base64 toàn bộ file lớn. Android xin quyền camera QR và quyền mạng phù hợp; iOS xin local network/Bonjour khi cần và kiểm chứng entitlement/Info.plist.
- Mô hình giao thức (đề xuất, chưa cố định): hello/version, pair, offer/accept, transfer, cancel, status, revoke. Tệp id ngẫu nhiên, metadata: tên, MIME, byte count, SHA-256, trạng thái. Hàng đợi giới hạn concurrent; kết quả kiểm tra checksum trước ghi cuối.
- Thiết kế bảo mật: TLS với khóa riêng lưu cục bộ, xác thực fingerprint chứng chỉ qua QR hoặc so mã xác minh ở 2 đầu; mã ghép nối ngắn hạn một lần, giới hạn thử; session token ngẫu nhiên, có revoke; không accept-all certificate. Chỉ nghe interface mạng riêng khi user bật; Firewall Windows giới hạn Private profile, không yêu cầu tắt firewall. Không UPnP/port-forward; không nhận tự động từ máy lạ; hạn mức kích thước và dung lượng, tên tệp chuẩn hóa, chống path traversal, tệp tạm rồi rename nguyên tử khi hoàn thành; không tự mở executable/macro. Không ghi token vào log; không gửi ra ngoài LAN. Kiểm thử threat model trước phát hành.
- Trạng thái/tiến độ: pending, accepted, transferring, verifying, completed, failed, cancelled. Retry an toàn, không tạo file trùng một cách âm thầm. Resume để sau khi cơ chế v1 ổn định. Timeout, dọn file tạm, không ghi đè nếu tên trùng.
- Phiên bản protocol độc lập phiên bản app để các bản cũ/new có thể báo không tương thích hoặc thỏa thuận capabilities.

## Lộ trình
| Giai đoạn | Công việc | Tiêu chí nghiệm thu |
|---|---|---|
| 0.1 | Build APK scan độc lập, fix native | APK có chữ ký, cài chạy không Metro, scan giấy thật, lưu/xuất offline, PDF 20 trang |
| 0.2 | Ghép nối LAN + HTTPS + QR/IP | Hai thiết bị xác nhận danh tính, revoke, từ chối người lạ, kết nối offline trên mạng riêng |
| 0.3 | Mobile → PC | PDF/JPG/PNG từ scan, progress, cancel, lưu trong thư mục PC chọn, SHA-256 khớp |
| 0.4 | PC → Mobile | Nhận tài liệu vào sandbox, PDF/ảnh mở xem; định dạng khác lưu nguyên dạng, tệp lớn không OOM |
| 0.5 | Nâng cao | Nhiều file, retry, lịch sử, hot spot, ghép nhiều máy, chọn thư mục, tiếp tục truyền nếu có nhu cầu |
| iOS | Build trên Mac, quyền LAN, giao diện iPad | Test iPhone/iPad thật, foreground transfer, không mất dữ liệu |

Không gắn OCR vào yêu cầu này; giai đoạn sau có thể dùng công cụ chuyển Word của PC Tool theo thao tác rõ ràng của người dùng.

## Ma trận kiểm thử
- Android ↔ Windows cùng Wi-Fi, LAN PC dây mạng, hotspot; Internet tắt hoàn toàn.
- iOS ↔ Windows: quyền local network được cấp/từ chối, app foreground, đổi mạng, thử khi máy ngủ.
- Một/nhiều PDF/JPG/PNG, tên Unicode tiếng Việt, tên trùng, 20 trang, file lớn (1 GB thử sau khi streaming ổn định).
- Mất mạng giữa chừng, file bị sửa, SHA-256 sai, hết dung lượng, hủy, máy gửi bị đóng; tệp chưa hoàn thành không xuất hiện như tệp hợp lệ.
- Máy lạ, QR hết hạn, chứng chỉ không khớp, replay token, đường dẫn độc hại, tệp nguy hiểm, nhấn từ chối, thu hồi thiết bị.
- Kiểm tra firewall, network trace không có upload ngoài LAN, quy trình cập nhật app không mất tài liệu.

## Quy trình quản lý
Repo CamScan chứa mobile source và protocol/contract/test fixtures. Repo PC-Tool-Rust chứa module PC Connect tương ứng. Không hardcode token/địa chỉ IP nhà người dùng. Cập nhật mỗi repo có changelog và phiên bản protocol tương thích; kiểm thử chéo trước release. APK nội bộ từ GitHub Actions chưa phải bản phát hành chính thức. Tạo khóa ký bền vững do chủ dự án quản lý trước khi thiết lập cập nhật trên app; dùng cùng certificate trong các bản sau để Android nâng cấp không xóa dữ liệu.

## Nguồn
- https://github.com/localsend/protocol
- https://github.com/localsend/localsend
- https://github.com/Zinit-mid/PC-Tool-Rust

