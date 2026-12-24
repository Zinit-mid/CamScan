# Nhật ký & kết quả kiểm thử — 24/12/2026

## Đã thực hiện
- Khảo sát npm: tải gói react-native-document-scanner-plugin 2.0.4, kiểm tra package.json, API TypeScript, Android Kotlin (ML Kit 16.0.0), Expo plugin, iOS VisionKit và LICENSE.
- npm install: thành công; package-lock.json khóa các phiên bản chính xác.
- expo install --check: dependencies up to date.
- TypeScript tsc --noEmit: thành công.
- Node unit test: 6/6 pass: bản chỉnh sửa mặc định độc lập, tứ giác hợp lệ, từ chối tứ giác giao nhau/ngược/quá nhỏ, đổi thứ tự 20 phần tử không mất trang ở mức dữ liệu, tìm kiếm tiếng Việt không dấu + lọc thư mục, preset chất lượng.
- Expo prebuild Android: thành công, sinh cấu hình native. Autolinking Android tìm được ScanImageModule.
- Metro Android production export: thành công, 619 modules, Hermes bundle 1.91 MB. Đây không phải APK và chưa xác nhận native runtime.
- APK: đã thử ./gradlew :app:assembleRelease --no-daemon nhưng Gradle 8.14.3 download báo Network is unreachable. ANDROID_HOME không được thiết lập, không tìm thấy SDK/adb. Chưa có APK. Chưa thể xác nhận biên dịch Kotlin/Swift hoặc chạy native.
- Không tạo hoặc push GitHub repo; chưa có repo đích do chủ dự án cung cấp.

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
1. Build Android CI; sửa lỗi compile/autolinking native nếu có.
2. Thực hiện D01–D11 trên ít nhất một Android có GMS; kiểm thử một máy cấu hình yếu.
3. Tối ưu chất lượng native: cân bằng chiếu sáng cục bộ, xử lý nét mảnh, đo RAM và PDF 20+ trang. Thêm recovery cho ảnh mồ côi nếu app bị kill giữa lúc ghi.
4. Thực hiện fallback CameraX/OpenCV tự phát hiện mép nếu cần các máy không GMS. Hiện có camera thường + chỉnh thủ công.
5. Build iOS trên Mac; rà soát camera permission, ngôn ngữ, backup và dung lượng. Sau nghiệm thu mới phát hành.
