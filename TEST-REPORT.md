# Nhật ký & kết quả kiểm thử — 24/12/2026

## Đã thực hiện
- Khảo sát npm: tải gói react-native-document-scanner-plugin 2.0.4, kiểm tra package.json, API TypeScript, Android Kotlin (ML Kit 16.0.0), Expo plugin, iOS VisionKit và LICENSE.
- npm install: thành công; package-lock.json khóa các phiên bản chính xác.
- expo install --check: dependencies up to date.
- TypeScript tsc --noEmit: thành công.
- Node unit test: 6/6 pass: bản chỉnh sửa mặc định độc lập, tứ giác hợp lệ, từ chối tứ giác giao nhau/ngược/quá nhỏ, đổi thứ tự 20 phần tử không mất trang ở mức dữ liệu, tìm kiếm tiếng Việt không dấu + lọc thư mục, preset chất lượng.
- Expo prebuild Android: thành công, sinh cấu hình native. Autolinking Android tìm được ScanImageModule.
- Metro Android production export: thành công, 619 modules, Hermes bundle 1.91 MB. Đây không phải APK và chưa xác nhận native runtime.
- Repository: https://github.com/Zinit-mid/CamScan — mã nguồn trên main.
- Lần CI #1 thất bại tại android-actions/setup-android@v3: sdkmanager không tìm thấy gói cũ `tools`. Đã sửa workflow để sử dụng SDK có sẵn và cài thành phần cần thiết.
- **CI #2 thành công**: https://github.com/Zinit-mid/CamScan/actions/runs/51473552083. npm ci, typecheck, 6/6 tests, Expo prebuild, Gradle assembleRelease và kiểm tra APK đều thành công. Build commit `13809051ad346002ad4a02d524cf3b534ea8cfc2`.
- APK arm64 nội bộ (39.839.174 byte), chữ ký APK v2 xác minh thành công; SHA-256 `cdc36fde1c2b939e4e3f0f3f087f89ce198e337c24877080bdb0e15ac33baefe`. Artifact: https://github.com/Zinit-mid/CamScan/actions/runs/51473552083/artifacts/17721274357. Đã tải, giải nén, đối chiếu SHA-256 và kiểm tra cấu trúc APK. Đây chưa phải bản phát hành chính thức; thiết bị thật và iOS chưa kiểm chứng.

## Kiểm thử thiết bị còn bắt buộc (chưa xác minh)
| ID | Hạng mục | Cách nghiệm thu |
|---|---|---|
| D01 | Chụp thẳng/nghiêng, ánh sáng yếu | native scanner có góc rõ, hình xuất không méo, không bỏ mất chữ; thử flash và tự động/chụp tay nếu UI hỗ trợ |
| D02 | Sách, A4, vở, đề toán | nét chữ mảnh, chữ viết tay, biểu đồ, dấu tiếng Việt và công thức còn nguyên |
| D03 | Cắt và phục hồi | kéo 4 góc, chỉnh phối cảnh, xoay/lọc, về ảnh gốc; băm ảnh gốc trước/sau không đổi |
| D04 | Khử bóng, màu/gray/BW | so sánh ảnh trước/sau dưới bóng đổ; báo độ mất nét, thử văn bản màu |
| D05 | 20 trang PDF | ít nhất 20 ảnh thật, đổi thứ tự, xóa/thêm/chụp lại; PDF đọc được, đúng 20 trang/thứ tự, không OOM |
| D06 | Offline | tải tài nguyên GMS trước, bật chế độ máy bay, scan/chỉnh/lưu/xuất; kiểm tra cả máy không GMS (camera thường) |
| D07 | Bền dữ liệu | dừng/buộc đóng/app restart khi chỉnh hoặc thêm trang; trang đã commit không mất; kiểm tra dung lượng gần đầy |
| D08 | Quyền & bảo mật | từ chối camera, chọn ảnh, chia sẻ; kiểm tra permission merge và lưu lượng mạng, iOS backup; không tải ảnh lên mạng |
| D09 | UI | điện thoại kích thước khác nhau, tablet, chữ lớn, xoay màn hình, sáng/tối; drag trang và tay nắm góc, ngôn ngữ native |
| D10 | Xuất | PDF A4/A5/tỉ lệ gốc, JPG, PNG, nhiều trang và 3 preset; dọn cache không mất ảnh gốc |
| D11 | Cài đặt | APK release nội bộ tự chạy không Metro; iOS ký và chạy trên thiết bị; kiểm tra cập nhật không mất dữ liệu |

## Việc tiếp theo
1. Android CI build — hoàn thành; giữ bản APK nội bộ để thử nghiệm.
2. Thực hiện D01–D11 trên ít nhất một Android có GMS; kiểm thử một máy cấu hình yếu.
3. Tối ưu chất lượng native: cân bằng chiếu sáng cục bộ, xử lý nét mảnh, đo RAM và PDF 20+ trang. Thêm recovery cho ảnh mồ côi nếu app bị kill giữa lúc ghi.
4. Thực hiện fallback CameraX/OpenCV tự phát hiện mép nếu cần các máy không GMS. Hiện có camera thường + chỉnh thủ công.
5. Build iOS trên Mac; rà soát camera permission, ngôn ngữ, backup và dung lượng. Sau nghiệm thu mới phát hành.


## 0.2.0 — phát triển
- TypeScript: đạt; Expo SDK dependency check: đạt; 9/9 unit tests, gồm 3 kiểm thử chọn bản cập nhật (phiên bản mới hơn, thứ tự semver, từ chối draft/URL không đúng/digest thiếu).
- Expo prebuild Android: đạt, sinh icon; keytool xác nhận chứng chỉ debug trùng bản 0.1.0.
- Kiểm thử thiết bị còn bắt buộc: camera một trang, camera nhiều trang 20 ảnh, tạm dừng/đóng app khi chụp, PDF đúng thứ tự, từ chối quyền camera; màn hình sáng/tối; cập nhật 0.1.0 → 0.2.0 giữ dữ liệu; cập nhật qua app từ phiên bản 0.2.0 lên bản mới hơn; từ chối APK sai package, chữ ký, hash và downgrade. CI chưa thay thế kiểm thử thiết bị.

- CI #3 0.2.0: thành công (9/9 tests, Android native, kiểm tra APK v2 và digest). APK 41.801.695 bytes, SHA-256 `a5c284c7149ccd0e4e4654aa1cfac8053db30d892723ccde6c33bf2c86c262d5`; chứng chỉ SHA-256 trùng 0.1.0. Prerelease https://github.com/Zinit-mid/CamScan/releases/tag/v0.2.0. Run https://github.com/Zinit-mid/CamScan/actions/runs/51498322217. Đã đối chiếu hash của tệp tải về; chưa kiểm chứng camera và cài đè trên thiết bị thật.

## 0.2.1 — sửa luồng scan
- Nguyên nhân 0.2.0: hai nút chính mở Expo Camera thường thay vì native scanner; các công cụ chỉnh ảnh nằm dưới ảnh lớn. Khôi phục native scanner làm luồng mặc định cho 1/nhiều trang; camera thủ công chuyển thành phương án riêng, mở chỉnh góc sau khi chụp. Thêm đường viền nối 4 góc, chừa khoảng đệm và tránh cuộn khi kéo góc; bộ lọc nhanh ở phía trên ảnh.
- Kiểm thử bổ sung: giới hạn native scanner một/nhiều trang và chụp lại; quy trình thật cần kiểm thử camera trên Android, chỉnh 4 góc, Rõ chữ/Trắng đen, 20 trang, cập nhật giữ dữ liệu và offline. Không tuyên bố đã kiểm thử trên điện thoại.

## 0.2.2 — CAMSCAN
- Đổi nhãn ứng dụng, tiêu đề giao diện, thông báo quyền/cập nhật và tiêu đề prerelease. Giữ nguyên package, thư mục dữ liệu, chứng chỉ ký thử nghiệm và quy ước tên APK tương thích updater cũ. CI build và cài đè thực tế cần xác minh.

## 0.2.3 — chụp liên tục
- Cập nhật luồng Nhiều trang: camera luôn mở giữa các lần chụp, tự lưu từng trang; nút Kết thúc mới mở chỉnh sửa. Máy scan native vẫn là lựa chọn riêng; camera thủ công vẫn giữ toàn khung.
- Unit tests: 2 bài kiểm tra phiên chụp 20 trang bảo toàn thứ tự và chụp lại đúng vị trí; 4 bài kiểm tra tứ giác trên hình mô phỏng (thẳng, nghiêng, tương phản thấp, chạm rìa, nhỏ, thiếu dữ liệu). Không phải thử camera thật. Cần kiểm tra tốc độ camera, phát hiện mép trên giấy thực, bóng đổ, chất lượng render, PDF 20 trang, cập nhật và iOS.

## 0.4.0
Thử nghiệm riêng thuật toán bằng Python/OpenCV trên 4 ảnh trích từ PDF người dùng. PDF đối chiếu 3.795.306 byte, xoay trái các trang ngang trong mẫu. Đã kiểm tra hình thu nhỏ. Không đưa ảnh vào Git. Bản Android dùng Kotlin, có khác biệt về lấy mẫu, làm nét và bù sáng. Cần kiểm thử thực tế camera, độ chính xác góc, ảnh màu, dấu và kích thước PDF nhiều trang. Chưa thử iOS.
