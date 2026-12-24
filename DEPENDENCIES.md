# Thư viện chính và giấy phép

Phiên bản đã cài (package-lock.json); license lấy từ metadata package đã cài. Phụ thuộc bắc cầu cần audit trước phân phối.

| Tên | Phiên bản | Giấy phép |
|---|---|---|
| expo | 54.0.38 | MIT |
| react | 19.1.0 | MIT |
| react-native | 0.81.5 | MIT |
| react-native-document-scanner-plugin | 2.0.4 | MIT |
| expo-file-system | 19.0.24 | MIT |
| expo-image-picker | 17.0.11 | MIT |
| expo-sharing | 14.0.8 | MIT |
| expo-sqlite | 16.0.10 | MIT |
| expo-image | 3.0.11 | MIT |
| expo-dev-client | 6.0.21 | MIT |
| react-native-safe-area-context | 5.6.2 | MIT |
| typescript | 5.9.3 | Apache-2.0 |
| @types/react | 19.1.17 | MIT |

- Document scanner repository: https://github.com/WebsiteBeaver/react-native-document-scanner-plugin (MIT, LICENSE-scanner.txt).
- Google ML Kit 16.0.0: https://developers.google.com/ml-kit/vision/doc-scanner/android (Google SDK terms, không coi là MIT).
- Apple VisionKit: https://developer.apple.com/documentation/visionkit/vndocumentcameraviewcontroller (Apple SDK terms).
- OpenCV: https://github.com/opencv/opencv (Apache-2.0 với các bản hiện hành; chưa tích hợp).
- React Native: https://github.com/facebook/react-native
- Expo: https://github.com/expo/expo
- Không tích hợp OCR, AI API hoặc server.

## Bổ sung 0.2.0
- Expo Camera 17.0.x (MIT): https://github.com/expo/expo/tree/main/packages/expo-camera
- React Native Paper 5.15.5 (MIT): https://github.com/callstack/react-native-paper
- Expo Vector Icons 15.x (MIT): https://github.com/expo/vector-icons

- Android org.opencv:opencv:4.10.0 — Apache-2.0, https://github.com/opencv/opencv/tree/4.10.0 — fermeture morphologique (nối vùng giấy). Xem LICENSE của OpenCV trước khi phân phối chính thức.
