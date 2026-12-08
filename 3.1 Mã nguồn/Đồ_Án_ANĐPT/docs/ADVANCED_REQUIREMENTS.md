# EXTENSION PROMPT — COMNGON ADVANCED SECURITY MODULES

## 1. Yêu cầu tổng quan

Tiếp tục phát triển dự án ComNgon dựa trên Master Prompt, README.md, kiến trúc và mã nguồn hiện tại.

Giữ nguyên toàn bộ nghiệp vụ, thương hiệu, giao diện, Admin Portal, User Portal và luồng DRM đã được xác định trước đó.

Mở rộng hệ thống bằng cách tích hợp các đề tài An toàn thông tin bổ trợ của giảng viên:

- Đề tài 10: Traitor Tracing bằng Fingerprinting.
- Đề tài 11: Đánh giá lỗ hổng và bảo vệ hệ thống lưu trữ tài sản số.
- Đề tài 12: Kiểm soát truy cập và MFA.
- Đề tài 8: Thủy vân số bền vững — phần nghiên cứu nâng cao.

DRM vẫn là đề tài trung tâm. Các module bổ sung phải phục vụ trực tiếp cho quy trình bảo vệ nội dung số.

Không xây dựng các module độc lập không liên quan đến nghiệp vụ web phim.

## 2. MODULE 01 — Identity & Access Management

Áp dụng đề tài số 12.

### Chức năng

- Authentication.
- Role-Based Access Control (RBAC).
- Entitlement-Based Access Control.
- Default Deny.
- Multi-Factor Authentication (MFA).
- Time-based One-Time Password (TOTP).
- Session Management.
- Device Management.
- Concurrent Streaming Control.
- Token Expiration.
- Rate Limiting.

### Luồng hoạt động

1. User đăng ký tài khoản.
2. User đăng nhập và được xác thực.
3. Backend xác định vai trò và quyền hạn.
4. Nếu là Admin, yêu cầu xác thực MFA.
5. Nếu là User, mặc định không có quyền xem phim.
6. User gửi yêu cầu hoặc kích hoạt QR Code.
7. Backend cấp Entitlement theo bộ phim.
8. Backend kiểm tra quyền trước mỗi yêu cầu phát và cấp khóa.
9. Từ chối các yêu cầu không hợp lệ.

### Giao diện Admin

Bổ sung các chức năng:

- Quản lý vai trò.
- Quản lý quyền truy cập.
- Quản lý phiên đăng nhập.
- Quản lý thiết bị.
- Thiết lập số phiên xem đồng thời.
- Thu hồi quyền xem.
- Theo dõi đăng nhập bất thường.

Nghiên cứu Keycloak làm phương án quản lý danh tính tập trung. Không triển khai song song hai hệ thống Authentication nếu không cần thiết.

## 3. MODULE 02 — Traitor Tracing & Fingerprinting

Áp dụng đề tài số 10.

Mục tiêu: Hỗ trợ xác định tài khoản hoặc phiên xem có liên quan đến bản sao video bị phát tán trái phép.

### Level 1 — Dynamic Watermark

Triển khai bắt buộc:

- Sinh Fingerprint ID ngẫu nhiên cho từng phiên xem.
- Liên kết Fingerprint ID với User ID, Video ID và Playback Session ID.
- Hiển thị watermark trong Shaka Player.
- Thay đổi vị trí watermark định kỳ.
- Không hiển thị thông tin cá nhân nhạy cảm.
- Lưu lịch sử cấp Fingerprint ID.

### Level 2 — Embedded Fingerprinting

Triển khai thử nghiệm trên một đoạn video mẫu:

- Tạo dấu nhận dạng riêng cho từng bản sao video.
- Nhúng dấu nhận dạng trực tiếp vào nội dung video bằng phương pháp phù hợp.
- Sử dụng FFmpeg cho quy trình xử lý media nếu phù hợp.
- Mã hóa video sau khi nhúng dấu nhận dạng.
- Phân phối bản sao tương ứng với người dùng được cấp quyền.
- Xây dựng cơ chế trích xuất hoặc đối chiếu dấu nhận dạng.
- Đánh giá khả năng nhận dạng sau khi video được nén hoặc thay đổi độ phân giải.

Không tạo bản sao riêng cho toàn bộ kho phim ở giai đoạn MVP vì chi phí xử lý và lưu trữ cao.

### Giao diện Admin — Content Tracing

Bổ sung một module gồm:

- Danh sách Fingerprint ID.
- Danh sách Playback Session.
- Tìm kiếm theo mã định danh.
- Thông tin video tương ứng.
- Tài khoản và phiên xem liên quan.
- Thời gian phát video.
- Upload đoạn video nghi ngờ bị phát tán.
- Trích xuất dấu nhận dạng nếu phương pháp hỗ trợ.
- Hiển thị kết quả đối chiếu.
- Lịch sử điều tra nội dung.

Phân biệt rõ dấu nhận dạng phiên xem, watermark hiển thị và fingerprint được nhúng trực tiếp vào nội dung.

Không tuyên bố Dynamic Watermark là một hệ thống Traitor Tracing hoàn chỉnh.

## 4. MODULE 03 — Digital Watermarking

Mở rộng từ đề tài số 8.

Nghiên cứu hai phương pháp:

### Visible Watermarking

- Watermark theo thương hiệu ComNgon.
- Watermark định danh phiên xem.
- Thay đổi vị trí và độ trong suốt.
- Hạn chế ảnh hưởng tới trải nghiệm xem phim.

### Invisible Watermarking

Triển khai dưới dạng thử nghiệm nâng cao:

- Nghiên cứu DCT hoặc DWT.
- Nhúng thông tin định danh bản quyền vào ảnh mẫu hoặc khung hình video.
- Xây dựng cơ chế trích xuất watermark.
- Kiểm tra độ bền sau khi nén, thay đổi kích thước hoặc cắt ảnh.
- Đánh giá chất lượng bằng PSNR, SSIM và tỷ lệ trích xuất thành công.

Có thể sử dụng Python, OpenCV, NumPy, PyWavelets và FFmpeg.

Không bắt buộc tích hợp Invisible Watermarking vào toàn bộ luồng streaming trong MVP.

Phân biệt watermark xác định chủ sở hữu nội dung với fingerprint xác định người nhận bản sao nội dung.

## 5. MODULE 04 — Security Assessment Center

Áp dụng đề tài số 11.

Xây dựng module Admin phục vụ quản lý kết quả kiểm thử bảo mật hệ thống ComNgon.

### Phạm vi kiểm thử

- Broken Access Control.
- IDOR/BOLA.
- Authentication Security.
- Session Security.
- SQL Injection.
- Cross-Site Scripting.
- CSRF.
- QR Code Replay.
- Activation Code Race Condition.
- Unauthorized Media Access.
- DRM License Authorization.
- Key Exposure.
- File Upload Security.
- Security Misconfiguration.

### Công cụ

- OWASP ZAP.
- Burp Suite Community.
- Postman.
- Playwright.
- Jest.
- Dependency Audit.

### Giao diện Security Center

Hiển thị:

- Tổng số test case.
- Số test case thành công.
- Số test case thất bại.
- Số lỗ hổng phát hiện.
- Mức độ nghiêm trọng: Critical, High, Medium, Low.
- Module bị ảnh hưởng.
- Mô tả lỗ hổng.
- Bằng chứng kiểm thử đã loại bỏ thông tin nhạy cảm.
- Phương án khắc phục.
- Trạng thái xử lý.
- Kết quả kiểm thử lại.

Hỗ trợ nhập kết quả kiểm thử từ báo cáo hoặc dữ liệu thực tế.

Không tạo dữ liệu quét giả và không tuyên bố hệ thống an toàn nếu chưa kiểm thử.

Chỉ kiểm thử trên môi trường ComNgon được cấp phép.

## 6. MODULE 05 — Secure Media Distribution

Bổ sung lớp bảo mật phân phối video bên cạnh DRM.

- Private Object Storage.
- Signed URL hoặc cơ chế media authorization tương đương.
- HTTPS.
- Media Access Token.
- Token Expiration.
- Anti-hotlink.
- Rate Limiting.
- Kiểm soát truy cập Manifest.
- Kiểm soát truy cập Media Segments.
- Audit Logging.

Luồng hoạt động:

1. User yêu cầu phát video.
2. Backend kiểm tra quyền xem.
3. Backend cấp Playback Session.
4. Backend cấp quyền truy cập media có thời hạn.
5. Shaka Player tải video đã mã hóa.
6. License Server kiểm tra quyền và cấp khóa ClearKey.
7. Player giải mã và phát video.
8. Hệ thống hiển thị watermark.
9. Hệ thống giám sát phiên xem.
10. Khi hết hạn hoặc bị thu hồi quyền, từ chối cấp quyền và khóa mới.

## 7. Cập nhật Admin Portal

Giữ nguyên các menu hiện tại và bổ sung:

- Identity & Access.
- Content Tracing.
- Watermark Management.
- Security Assessment.
- Security Monitoring.

Có thể nhóm các chức năng này trong menu Security Center để tránh sidebar quá dài.

## 8. Cập nhật cơ sở dữ liệu

Bổ sung hoặc mở rộng các bảng phù hợp:

- mfa_credentials.
- user_devices.
- fingerprint_records.
- watermark_records.
- tracing_investigations.
- security_test_cases.
- security_test_results.
- vulnerability_reports.
- security_events.

Không tạo bảng trùng lặp với schema đã có. Sử dụng migration để cập nhật cơ sở dữ liệu.

## 9. Luồng hoạt động tổng thể sau khi mở rộng

ADMIN:

Đăng nhập → MFA → Tạo bộ phim → Upload video → Transcoding → Mã hóa DRM → Kiểm tra → Phát hành → Quản lý quyền xem → Giám sát bảo mật.

USER:

Đăng ký → Đăng nhập → Chọn phim bị khóa → Gửi yêu cầu hoặc quét QR → Cấp quyền xem → Chọn tập phim → Xác thực quyền → Cấp phiên xem → Cấp khóa ClearKey → Phát video → Hiển thị watermark → Ghi nhận phiên xem.

CONTENT TRACING:

Phát hiện bản sao nghi ngờ → Trích xuất hoặc đọc mã định danh → Đối chiếu Fingerprint ID → Xác định tài khoản hoặc phiên xem liên quan → Tạo báo cáo điều tra.

SECURITY ASSESSMENT:

Kiểm thử → Phát hiện lỗ hổng → Phân loại mức độ → Khắc phục → Kiểm thử lại → Báo cáo.

## 10. Thứ tự ưu tiên

### P0 — Bắt buộc

- DRM ClearKey.
- Shaka Player.
- Shaka Packager.
- License Server.
- RBAC.
- Access Control.
- Admin Approval.
- QR Code Activation.
- Audit Logging.

### P1 — Bảo mật bổ sung

- MFA.
- Signed Media Access.
- Dynamic Watermark.
- Playback Fingerprint ID.
- Session Management.
- Security Testing.
- Security Assessment Center.

### P2 — Nghiên cứu nâng cao

- Embedded Fingerprinting.
- Invisible Watermarking.
- DCT/DWT Watermarking.
- Fingerprint Extraction.
- Đánh giá độ bền của watermark.

Hoàn thiện và kiểm thử P0 trước khi chuyển sang P1 và P2.

## 11. Yêu cầu thực thi

- Đọc mã nguồn và kiểm tra tiến độ dự án hiện tại.
- Xác định các module đã có và chưa có.
- Không viết lại hệ thống từ đầu.
- Không phá vỡ luồng DRM hiện tại.
- Cập nhật IMPLEMENTATION_PLAN.md.
- Cập nhật ARCHITECTURE.md.
- Cập nhật SECURITY.md và Threat Model.
- Triển khai từng module theo mức độ ưu tiên.
- Chạy test thực tế.
- Ghi rõ kết quả, giới hạn và các phần chưa hoàn thành.
- Không đưa ra tuyên bố bảo mật vượt quá khả năng đã kiểm chứng.

Mục tiêu cuối cùng là xây dựng ComNgon thành một nền tảng nghiên cứu bảo mật nội dung số đa lớp, trong đó DRM là trung tâm, Access Control quản lý quyền xem, Fingerprinting hỗ trợ truy vết và Security Assessment đánh giá hiệu quả bảo mật.