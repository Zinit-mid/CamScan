# CAMSCAN 0.6.3 — mã nguồn thử nghiệm

Ứng dụng scan ảnh tài liệu offline, tiếng Việt, React Native/Expo SDK 54.
Đây là bản phát triển; Android có CI build, chưa nghiệm thu đầy đủ trên điện thoại. Không phải bản phát hành chính thức.

## Kiến trúc

- `src/App.tsx`: giao diện thư viện, native scanner, camera dự phòng, chọn ảnh, xem/chỉnh trang, kéo đổi thứ tự, thư mục, tìm kiếm, cài đặt, xuất.
- `src/model.ts`: cấu trúc Document/Page/Edit, kiểm tra tứ giác lồi, tìm kiếm không dấu, mức chất lượng.
- `src/storage.ts`: SQLite với WAL, lưu từng trang ngay sau khi copy thành công; ảnh gốc và bản xem trước lưu trong sandbox riêng; đường dẫn tương đối giúp tránh lỗi đổi vị trí sandbox iOS.
- `modules/scan-image`: Expo native module; Android Kotlin dùng Bitmap/Matrix.setPolyToPoly, ColorMatrix, PdfDocument; iOS Swift dùng CoreImage, CGImageSource và UIGraphicsPDFRenderer. Xử lý ảnh từng trang, không tạo ảnh giả, không OCR.
- `tests/model.test.ts`: kiểm thử logic độc lập thiết bị.
- `.github/workflows/android-test.yml`: CI build APK arm64 dùng ký thử nghiệm do Expo tạo, tạo GitHub prerelease khi CI đạt.

Mỗi ảnh gốc do native scanner hoặc picker trả về được sao chép trực tiếp vào thư mục tài liệu. Native scanner chỉ trả ảnh đã cắt, không trả toàn bộ khung hình camera; dùng Camera thường hoặc nhập ảnh nếu cần giữ toàn bộ khung hình. Xoay/chỉnh góc/lọc ảnh không ghi đè bản gốc. Chụp lại giữ lần chụp trước; có thể phục hồi từ màn chỉnh sửa. Xóa tài liệu là thao tác chủ động có xác nhận.

## Build Android (Windows, Linux)

Cài Node 22+, JDK 17, Android Studio và Android SDK (chấp nhận license, platform/Build Tools/NDK theo phiên bản Expo SDK 54). Thiết lập ANDROID_HOME và adb. Mạng cần cho tải thư viện, Gradle, SDK và lần chuẩn bị scanner đầu tiên.

```bash
npm ci
npm run typecheck
npm test
npx expo prebuild --platform android --no-install
npx expo run:android
```

Dev build: chạy `npm start` và kết nối máy dev, chỉ phục vụ phát triển. Muốn sử dụng độc lập offline, build APK release nội bộ:

```bash
cd android
./gradlew :app:assembleRelease
# Windows: gradlew.bat :app:assembleRelease
```

APK tại `android/app/build/outputs/apk/release/`. Cấu hình sinh tự động của Expo thường ký release bằng debug key, chỉ sử dụng kiểm thử; không đưa lên Store. Kiểm tra chữ ký bằng apksigner trước khi phân phối. Build arm64 trong CI; muốn hỗ trợ thêm ABI thì thay biến reactNativeArchitectures. Lần đầu mở native scanner trên Android cần Google Play Services hỗ trợ và tải tài nguyên đầy đủ. Với máy không GMS, camera thường + chỉnh góc thủ công là giải pháp tạm thời; chưa có tự nhận diện mép offline bằng CameraX/OpenCV.

## Build iOS/iPadOS
Cần macOS, Xcode tương thích Expo SDK 54, CocoaPods, Apple signing.
```bash
npm ci
npx expo prebuild --platform ios --no-install
npx pod-install
npx expo run:ios --device
```
Chưa xác minh compile Swift, ký hay cài iOS. Native scanner VisionKit phụ thuộc thiết bị và ngôn ngữ hệ điều hành. Không cần tài khoản trong app.

## Quyền riêng tư
Không có endpoint upload, OCR, tài khoản, analytics hoặc server của app; Expo OTA tắt. Android chặn quyền microphone, bộ nhớ đọc/ghi cũ và media audio/video, tắt backup Android; CAMERA dùng cho phương án dự phòng. INTERNET mặc định của React Native/Expo không đồng nghĩa gửi tài liệu; cần kiểm tra merged manifest và network trace trên release. Hệ điều hành/Google Play Services có thể tự tải tài nguyên hoặc backup dữ liệu theo thiết lập hệ thống, chưa kiểm chứng chính sách iOS backup. Chia sẻ tệp là do người dùng chủ động. Gỡ app có thể xóa tài liệu chưa xuất.

## Sử dụng
1. Scan tài liệu hoặc nhập ảnh; dùng camera thường nếu máy scan chưa sẵn sàng.
2. Mở trang, chỉnh góc, xoay, lọc; bấm Áp dụng để tạo bản xem trước. Bấm Khôi phục để về ảnh nhận ban đầu.
3. Kéo tay nắm dưới thumbnail hoặc nút mũi tên để sắp xếp; đặt tên, chọn thư mục.
4. Xuất PDF/JPG/PNG, chọn khổ PDF A4/A5/tỉ lệ gốc, chọn chất lượng.
5. Xem thumbnail trước khi xuất; chia sẻ file đã tạo hoặc lưu tất cả vào thư mục trên Android. iOS dùng Share → Save to Files.
6. Cài đặt: giao diện sáng/tối/hệ thống, dung lượng, xóa bản xuất tạm (không xóa tài liệu).

Giới hạn: xử lý giảm bóng bản đầu là tăng gamma toàn ảnh, không phải thuật toán khử bóng cục bộ. Bộ lọc trắng đen ngưỡng cố định có thể mất nét nhỏ; mặc định ảnh gốc. Render tối đa 3500 px ở chất lượng cao; PNG không có điều chỉnh nén theo chất lượng, chỉ độ phân giải. Xem trước PDF hiện là ảnh từng trang trước khi tạo, chưa có trình đọc PDF tích hợp. Điều khiển flash, nhận diện mép và chụp tự động trong native scanner phụ thuộc native UI; không có API cờ riêng từ plugin. Ngôn ngữ của màn native theo hệ điều hành. Tương tác, R/W thực tế, hiệu năng, chất lượng ảnh và bảo mật chưa được xác nhận bằng điện thoại thật.

## Kiểm thử và phát hành
Xem TEST-REPORT.md và DEPENDENCIES.md. Chỉ sau khi build native thành công và vượt checklist thiết bị mới coi là bản thử nghiệm ổn định. Sau khi user cung cấp repo GitHub riêng, đưa mã nguồn và workflow vào repo; không tạo release chính thức trước nghiệm thu.

## Kết nối với PC Tool Rust (kế hoạch)
Chi tiết kiến trúc, lộ trình và tiêu chí nghiệm thu tại [docs/SCANVIET-CONNECT.md](docs/SCANVIET-CONNECT.md). Chưa triển khai truyền tệp. CI Android thực hiện khi push main hoặc chạy thủ công. APK kiểm thử chưa phải release chính thức.

Repository chính thức: https://github.com/Zinit-mid/CamScan (tên repo CamScan; tên ứng dụng CAMSCAN).


## Bản 0.2.0 — chụp liên tiếp và cập nhật trong ứng dụng
- Trang chủ: Một trang (lưu rồi mở tài liệu), Nhiều trang (camera giữ mở, mỗi lần chụp lưu ngay vào cùng tài liệu; Hoàn tất rồi Xuất tệp → PDF), Quét tự động (máy scan native). Camera chụp liên tiếp có khung hướng dẫn, không tự phát hiện giấy; dùng Quét tự động nếu cần căn mép tự động.
- React Native Paper 5.15.5, thiết kế màu navy/mint và icon tài liệu quét riêng; giữ thư viện, chỉnh sửa, xuất file.
- Cài đặt → Phiên bản ứng dụng → Kiểm tra cập nhật. Đọc bản thử nghiệm từ GitHub Releases của CamScan, tải APK với tiến độ. Kiểm tra SHA-256, package ID, versionCode mới hơn và chữ ký trùng bản đang cài trước khi mở trình cài đặt hệ thống. Android có thể yêu cầu cấp quyền cho CAMSCAN cài ứng dụng; quay lại và bấm Cài đặt cập nhật một lần nữa. Không gỡ app để cập nhật.
- Từ 0.1.0 lên 0.2.0 cần cài APK một lần do 0.1.0 chưa có trình cập nhật. Bản thử nghiệm vẫn dùng khóa debug của bản 0.1.0 để cài đè (khóa debug không thích hợp cho phát hành chính thức); trước production cần khóa riêng bền vững, quy trình chuyển đổi/sao lưu dữ liệu và xác minh chữ ký.
- Bản cập nhật chỉ tải từ URL GitHub CamScan chính xác và yêu cầu digest do GitHub cung cấp; không tự cài ngầm. Không yêu cầu kết nối mạng cho camera thường.
- Chưa kiểm thử camera và trình cài đặt trên thiết bị thật. Chưa mở rộng kết nối PC Tool.

## 0.2.1 — Khôi phục luồng scan tài liệu
- Một trang và Nhiều trang mở native scanner có tự căn mép như 0.1.0. Một trang giới hạn 1 ảnh trên Android; iOS phụ thuộc VisionKit.
- Camera thủ công giữ ảnh toàn khung, chụp liên tiếp và mở chỉnh bốn góc trang đầu sau khi hoàn tất. Có thể chọn thumbnail để chỉnh các trang còn lại.
- Chỉnh khung và làm nét/bộ lọc ở ngay phía trên ảnh; bộ lọc nhanh áp dụng từng trang, ảnh gốc không bị ghi đè. Vẫn giữ xoay, khôi phục, chụp lại, chỉnh độ sáng/tương phản/độ nét, giảm tối và quản lý nhiều trang.
- Native scanner chỉ cung cấp ảnh đã cắt; không có nhận diện mép tự động trong camera thủ công. Không thay đổi dữ liệu SQLite hoặc định dạng tài liệu.
- Cập nhật qua Cài đặt → Kiểm tra cập nhật, internet chỉ cho thao tác cập nhật và tài nguyên native scanner lần đầu.

## 0.2.2 — Đổi tên ứng dụng
Tên hiển thị CAMSCAN. Giữ nguyên package `vn.scanviet.app`, icon, dữ liệu nội bộ và tên APK `ScanViet-<version>-arm64.apk` để trình cập nhật các phiên bản cũ nhận được bản mới. Không thay đổi chức năng scan hoặc chỉnh ảnh từ 0.2.1.

## 0.2.3 — Camera chụp liên tục
Nút Nhiều trang và Chụp liên tục mở camera trong ứng dụng. Mỗi lần bấm nút chụp sẽ lưu một trang, giữ camera mở và tự sẵn sàng cho lần tiếp theo, không yêu cầu xác nhận hoặc quay lại. Nút Kết thúc mới mở trình chỉnh sửa. Căn mép hậu kỳ offline dùng preview xám nhỏ và tứ giác lồi; ưu tiên giấy sáng trên mặt nền tối, không tự crop khi thiếu độ tương phản hoặc giấy chạm rìa. Ảnh nguồn đầy đủ được giữ, chỉnh 4 góc và bộ lọc vẫn hoạt động. Máy scan native (tự phát hiện mép và có thể tự chụp tùy thiết bị) vẫn có nút riêng. Camera liên tục cần một lần bấm chụp cho mỗi trang, không phải tự bấm shutter khi thay tờ. iOS chưa build/test.

## 0.3.0 — Lọc sau khi kết thúc
Nhiều trang → chọn bộ lọc cho các lần chụp sau → Kết thúc. Ảnh gốc lưu từng trang, xử lý tuần tự ảnh xem trước sau khi kết thúc, xuất lại từ gốc. Lựa chọn bộ lọc đang chờ chỉ ở bộ nhớ trong phiên. Đóng đột ngột có thể phải lọc lại. Trong Làm nét / Bộ lọc có thể áp dụng cho cả tài liệu, giữ góc và xoay riêng.
Android thử nghiệm lấy mẫu bề mặt xem trước Expo Camera, không thêm OpenCV. Tự chụp mặc định tắt. Khi bật, giữ giấy ổn định rồi đưa tờ cũ ra khỏi khung khoảng một giây. Khung gợi ý có thể lệch tùy máy, ảnh lưu được dò mép lại. Nếu không đọc được bề mặt, dùng nút chụp. Chế độ tự động điều chỉnh theo độ sáng, không nhận dạng nội dung. Chưa kiểm thử thiết bị, iOS chụp tay.

## 0.4.0 Android
Nhiều trang → Tự động → Kết thúc. Dò nền giấy gần trung tính, nối vùng bằng OpenCV, khớp bốn cạnh độc lập rồi chỉnh phối cảnh. Không chắc thì thử bộ dò cũ hoặc giữ nguyên khung. Chế độ Tự động tăng nét và bù sáng cục bộ. Cài đặt có tùy chọn xoay trái giấy ngang trong phiên chụp hàng loạt (mặc định tắt để bảo toàn giấy ngang). Không xác định hướng chữ. PDF Android nhúng JPEG trực tiếp, khổ giấy theo hướng ảnh. Thử nghiệm trên thiết bị trước khi dùng tài liệu quan trọng.

## 0.5.0
Xuất tệp → sửa tên riêng trước khi tạo. Android: Xem PDF sau khi tạo hoặc Mở PDF trên điện thoại từ trang chủ. Dùng Trước/Sau và hai ngón để phóng ảnh. Tệp ngoài cần cho phép đọc và truy cập ngẫu nhiên, chưa hỗ trợ mật khẩu. Lưu vào thư mục để giữ bản PDF sau khi dọn cache. Camera dùng JPEG chất lượng tối đa, xuất mặc định Cao, giảm lấy mẫu trước cắt tùy RAM. Chưa thử thiết bị thật.

## 0.5.1 — Tài liệu gần đây
Tích ô hoặc nhấn giữ để chọn. Chọn tất cả chỉ gồm kết quả đang hiển thị. Đổi từ khóa hoặc thư mục sẽ bỏ chọn. Chuyển đến thư mục có sẵn, thư mục mới hoặc Chưa phân loại trong app. Xóa có xác nhận, không hoàn tác. Không thay đổi các bản đã xuất ra bên ngoài.

## 0.6.0 — Sửa lỗi nền & Kết nối PC Tool Rust (LAN)
Sửa rò rỉ RAM và chạm kéo trong trình đọc PDF offline, kẹp cận mảng bù sáng cục bộ, thêm nút Back Android, debounce đổi tên tài liệu, dọn file preview mồ côi khi khởi động và chuyển danh sách trang chủ sang FlatList. Bổ sung **CamScan Connect v1** (`Kết nối PC`): quét mã QR hoặc nhập IP/Cổng/PIN để gửi PDF/ảnh sang PC Tool Rust và tải tài liệu từ PC về máy trong mạng LAN/Wi-Fi/Hotspot (chỉ IPv4 nội bộ, đối chiếu SHA-256). Chưa kiểm thử trên thiết bị thật.

## 0.6.1 — Làm nét mạnh bằng OpenCV cho ảnh gửi / nhập
Thay bộ làm nét 1-pixel cũ bằng pipeline **OpenCV 4.10.0** (`Enhance.kt`): khử nhiễu JPEG giữ cạnh (`bilateralFilter`), tách nền chiếu sáng cục bộ (Background Division + Magic Color), tăng tương phản cục bộ `CLAHE` (Lab), Unsharp Mask đa bán kính tỉ lệ theo độ phân giải ảnh (đến 100%) và ngưỡng thích nghi cục bộ (`adaptiveThreshold`) cho Trắng đen. Sửa thanh lọc nhanh khi nhập ảnh để áp dụng đầy đủ preset làm nét + tách nền, bổ sung nút **Làm nét mạnh (ảnh gửi/mờ)**.

## 0.6.2 — Gửi nhanh tệp / ảnh / PDF sang PC (1 chạm)
Bổ sung nút **Gửi nhanh tệp sang PC** ngay trang chủ, khung **Gửi nhanh từ điện thoại sang PC** trong mục *Kết nối PC* (chọn nhiều tệp bất kỳ trên máy qua Android SAF `ACTION_OPEN_DOCUMENT`, chọn nhiều ảnh từ thư viện, hoặc bấm **Gửi PDF** 1 chạm cho tài liệu CAMSCAN), cùng nút **Gửi PC** trong màn hình xem tài liệu và thanh chọn nhiều tài liệu. Hỗ trợ tải lên trực tiếp từ `content://` có kiểm tra giới hạn 250 MB và xác minh SHA-256.

## 0.6.3 — Thông báo lỗi kết nối LAN tiếng Việt & mở nhanh Kết nối PC
Chuyển các lỗi mạng LAN (`SocketTimeoutException`, từ chối kết nối, khác mạng Wi-Fi) sang thông báo tiếng Việt rõ nguyên nhân trong `LanConnect.kt` và `formatLanError`, thêm nút **Mở Kết nối PC** ngay trên hộp thoại báo lỗi gửi tệp, đồng bộ tự động IP/cổng trong màn hình Kết nối PC.
