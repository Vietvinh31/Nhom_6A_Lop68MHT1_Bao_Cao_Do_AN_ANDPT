# Rà soát cuối ComNgon

Phạm vi: mã nguồn và môi trường Windows local trong thư mục dự án, đối chiếu đề tài 02, yêu cầu gốc và các thay đổi người dùng đã yêu cầu. Đây không phải chứng nhận an toàn production.

## Kết luận và trạng thái kiểm tra

**Đủ luồng chính để trình diễn đề tài 02 trên môi trường local đã kiểm tra.** Lượt chạy tổng cuối đạt cả 10 bước, gồm 35/35 bài trình duyệt, không bỏ qua bài và không tự retry. Kết quả máy đọc được nằm tại [full-suite.json](evidence/full-suite.json). Phần mềm đã có chu trình đóng gói, mã hóa, cấp phép và phát thực tế; hồ sơ nộp bài và kiểm chứng triển khai bên ngoài vẫn cần hoàn thiện như các mục bên dưới.

| Kiểm tra local | Kết quả lượt cuối | Bằng chứng |
| --- | --- | --- |
| Typecheck backend/tests/User/Admin, ESLint, build backend và hai web | Đạt | [checks-final.json](evidence/checks-final.json) |
| Unit test | 5/5 đạt | Cùng báo cáo checks |
| Database mới | 6 migrations, 32 bảng; đạt | [migration.json](evidence/migration.json) |
| API integration/security | 40/40 đạt | [integration.json](evidence/integration.json) |
| Advanced Security | 21/21 đạt | [advanced-security.json](evidence/advanced-security.json) |
| Assessment hardening | 6/6 đạt | [assessment-security.json](evidence/assessment-security.json) |
| Đăng nhập và mở khóa demo | 6/6 đạt | [demo-usability.json](evidence/demo-usability.json) |
| Kích hoạt vĩnh viễn, race/replay, thu hồi | 10 nhóm đạt | [permanent-activation.json](evidence/permanent-activation.json) |
| Streaming upload | 7/7 đạt, gồm multipart 16 MB và pipeline thật | [upload-streaming.json](evidence/upload-streaming.json) |
| Đối chứng mã hóa bằng FFmpeg | Không khóa/sai khóa bị từ chối; khóa đúng giải mã được | [drm-proof.json](evidence/drm-proof.json) |
| Browser E2E | 35/35 đạt, 0 thất bại, 0 bỏ qua; khoảng 8 phút | [playwright.json](evidence/playwright.json) |
| Dependency audit | 0 vulnerability được báo cáo, cả production và dev | [dependency-audit-final.json](evidence/dependency-audit-final.json) |

Đã kiểm tra liên kết tài liệu, `git diff --check`, giữ nguyên ba tài liệu yêu cầu gốc. `.env`, `.runtime`, `.tools` và `node_modules` bị Git ignore và không được theo dõi trong repository. Không reset database, không đổi khóa/mật khẩu và không đẩy GitHub trong lượt này.

## Đối chiếu nội dung đề tài 02

| Nội dung cần thể hiện | Đã triển khai | Nơi kiểm chứng |
| --- | --- | --- |
| Đầu vào và xử lý video | Upload riêng tư, lưu metadata PostgreSQL, worker FFmpeg tạo các mức chất lượng | Quản lý phim → tập phim → upload và tiến độ xử lý |
| Đóng gói và mã hóa | Shaka Packager, MPEG-DASH, CENC; KID riêng, khóa được mã hóa khi lưu | DRM → thông tin đóng gói: ContentProtection, KID, phân đoạn, SHA-256 |
| Chứng minh nội dung đã mã hóa | Giải mã cùng phân đoạn với không khóa, khóa sai, khóa đúng; hiển thị khung hình giải mã thật | DRM → Chạy kiểm chứng |
| Cấp phép sử dụng | Kiểm tra tài khoản, phiên, quyền xem, tập phim và KID tại playback/media/license | Thử USER chưa có quyền, cấp quyền, chặn/cho phép license, thu hồi |
| Trình phát | Shaka Player sử dụng EME/ClearKey, phát video mã hóa thật | Nhật ký Shaka, `org.w3.clearkey`, HTTP license và thời gian phát tăng |
| Bằng chứng trình bày | Hồ sơ từng video, kết quả đối chứng, nhật ký trình phát và máy chủ; không xuất khóa/token | DRM → tải bằng chứng; [kịch bản trình diễn](DRM_WORKFLOW.md) |

Trang DRM nằm trong Admin để người trình bày điều khiển thí nghiệm. Tài khoản USER thử nghiệm riêng vẫn đi qua kiểm tra quyền tại máy chủ, không dùng quyền preview của Admin để giả lập người xem.

## Các sửa đổi của lượt rà soát này

1. Đồng bộ hướng dẫn đăng nhập, Swagger và thông báo upload: Admin đăng nhập bằng mật khẩu theo yêu cầu hiện tại; User đã bật TOTP vẫn phải xác thực. Không thay mật khẩu, `.env` hoặc dữ liệu phim cũ.
2. Cập nhật bốn bài kiểm thử trình duyệt đang tìm nhãn giao diện cũ. Giữ nguyên kiểm tra upload thật, mã hóa, phát thử, xác nhận và phát hành.
3. Bổ sung lọc token phiên thử DRM, token media, CSRF, TOTP và trường khóa JWK khỏi bằng chứng nhập vào Security Center; có unit test hồi quy.
4. Ngăn đăng ký/đăng nhập thông thường bằng địa chỉ nội bộ dành cho phiên thử DRM. Khi địa chỉ trùng tài khoản có sẵn nhưng không thuộc phiên thử của Admin, hệ thống từ chối dùng tài khoản đó.
5. Bổ sung kiểm thử đặt lại mật khẩu: phản hồi không lộ tài khoản/token, hết hạn, hai yêu cầu đồng thời chỉ thành công một lần, không dùng lại token, mật khẩu cũ và phiên cũ mất hiệu lực.

Lượt tổng đầu có 4 bài browser thất bại vì nhãn giao diện thay đổi; các nhóm backend đều đạt. Sau cập nhật, nhóm 8 bài liên quan đạt; 4 bài bổ sung về phiên thử và đặt lại mật khẩu cũng đạt. Lượt tổng cuối chạy lại toàn bộ và đạt 35/35 bài browser. Trong lúc thêm test, đã sửa cleanup tài khoản fixture theo ràng buộc UserDevice; một lần chạy sớm khi API chưa sẵn sàng báo lỗi kết nối và được chạy lại sau health check. Không bỏ qua assertion để lấy kết quả đạt.

## Phạm vi và lựa chọn hiện tại

- Cổng User và Admin là hai ứng dụng riêng, dùng chung API/PostgreSQL. File video nằm trong storage thuộc `.runtime`; database lưu metadata, quyền, phiên và đường dẫn. File phim không được nhét trực tiếp vào bảng database.
- Theo yêu cầu bổ sung, phim có hai chế độ **Có DRM / Không DRM**. Clear DASH không gọi license; việc truy cập video vẫn cần quyền. Chọn phim **Có DRM** khi bảo vệ đề tài 02.
- Admin không còn bắt buộc Authenticator theo yêu cầu của chủ dự án. QR kích hoạt cấp quyền phim; QR Authenticator thiết lập xác thực tài khoản. Chưa có thanh toán thật.
- Môi trường local dùng hàng đợi PostgreSQL và filesystem. Cấu hình Redis/BullMQ, MinIO, Nginx/Docker cần được kiểm chứng riêng khi triển khai.
- Các đề tài 8/10/11/12 là phần bổ trợ. DCT đã có thí nghiệm; Keycloak/DWT chỉ là phương án nghiên cứu, không ghi là đã triển khai.

## Giới hạn phải nói rõ khi bảo vệ

- ClearKey là mô phỏng DRM phục vụ học tập, không thay Widevine/PlayReady/FairPlay; không ngăn quay màn hình hoặc bảo đảm khóa không thể bị lấy ở thiết bị người xem. Không công khai khóa trong giao diện, source, URL, manifest hay log; phản hồi license được cấp cho phiên hợp lệ là một phần giao thức ClearKey.
- Phép giải mã đối chứng trên Admin kiểm tra một khung hình từ phân đoạn đầu, không chứng nhận mọi phân đoạn của cả phim. Thu hồi chặn yêu cầu tiếp theo, không lấy lại phần đã tải/giải mã.
- Watermark hiển thị không phải bằng chứng pháp chứng. Kết quả DCT đã đo trên dữ liệu mẫu: ảnh nhận dạng **3/4**, video **1/4** phép thử. Các phép biến đổi thất bại được giữ trong báo cáo, không đổi thành kết quả đạt.
- Chưa xác minh deployment cloud, HTTPS/domain thật, SMTP ngoài, backup/restore thực tế, tải cao, ZAP/Burp độc lập, camera QR vật lý và Safari/Firefox/iOS/Android. Chromium desktop/mobile giả lập không thay cho thiết bị thật.
- `npm audit` chỉ phản ánh advisories và lockfile tại lần chạy; không thay thế pentest.

## Hồ sơ nộp bài ngoài mã nguồn

README đã hướng dẫn cài đặt, khởi chạy, sử dụng và vị trí dữ liệu. Chưa tìm thấy trong repository các bản hoàn chỉnh của **báo cáo thuyết minh, slide bảo vệ, video demo 3–5 phút và bảng phân công nhóm**. Nếu các file này đang ở nơi khác, cần gom vào bộ hồ sơ nộp; không suy ra rằng chúng chưa được làm.

## Chạy lại kiểm tra

Giữ hệ thống local đang chạy bằng `START_COMNGON.cmd`, mở PowerShell tại thư mục dự án:

```powershell
node scripts/checks.mjs --build
node scripts/test-local.mjs
```

Máy có bộ công cụ local có thể thay `node` bằng `.\.tools\node\node.exe`. Bộ integration tạo dữ liệu kiểm thử có nhãn trong database local; không chạy trên production. Không cần seed lại, không xóa `.env` hay `.runtime` để chạy kiểm tra.
