# Hướng dẫn module bảo mật nâng cao

Chạy theo [START_HERE](../../START_HERE.md), đăng nhập Admin và mở **Security Center**. Các module mở rộng sử dụng cùng NestJS, PostgreSQL và luồng DRM hiện tại.

## 1. Identity & Access

- Xem hai vai trò USER/ADMIN, thiết bị và phiên đăng nhập; không tạo thêm hệ Authentication.
- User → Tài khoản → Xác thực hai bước → nhập mật khẩu → quét Authenticator → xác nhận mã. Admin chỉ được nâng vai trò cho tài khoản đã bật MFA, không bị khóa.
- Đổi vai trò thu hồi phiên đăng nhập/playback. Không được tự đổi vai trò; phải giữ một Admin hoạt động.
- Thiết lập 1–5 phiên xem đồng thời và opacity 0.2–0.8. Khi hạ giới hạn, phiên cũ vượt mức bị thu hồi.
- Thu hồi thiết bị vô hiệu các session liên quan. Định danh thiết bị là cookie ngẫu nhiên; việc xóa cookie tạo trình duyệt mới, không phải cơ chế khóa phần cứng.
- TOTP hiện lưu mã hóa trong bảng User đã có, không tạo bảng credential trùng lặp. Enrollment chưa xác nhận không bật MFA.

## 2. Content Tracing

### Level 1 — mã phiên hiển thị

User mở một tập → player hiện `ComNgon · CN-…`. Mã ngẫu nhiên gắn User/Episode/PlaybackSession, đổi vị trí và độ trong suốt theo chu kỳ 15 giây. Admin tìm mã CN trong Content Tracing để đối chiếu tài khoản và thời gian. Mã không chứa email/IP.

### Level 2 — bản sao có fingerprint nhúng

1. Cấp quyền xem phim demo cho một User.
2. Content Tracing → **Tạo bản sao thử nghiệm** → chọn User và tập DEMO đã phát hành, dài không quá 30 giây.
3. Worker nhúng DCT vào nội dung video, tạo bản 480p, đo các phép biến đổi, sau đó mã hóa CENC bằng KID/key riêng.
4. Chờ READY. Khi User đó mở tập, backend tự chọn bản sao của họ; User khác nhận bản chung hoặc bản riêng tương ứng. Không có API cho User tự chọn người nhận/KID.
5. Có thể thu hồi bản thử nghiệm: các phiên đang dùng bản này mất hiệu lực. Quyền xem phim độc lập vẫn tồn tại; phiên mới có thể dùng bản chung.

Một người/tập chỉ tạo một bản thử nghiệm. Job FAILED giữ lỗi để điều tra; chưa có workflow ghi đè/retry bản nhúng. Không tạo hàng loạt cho kho phim.

### Điều tra một mẫu

1. **Mở điều tra**: tiêu đề, ghi chú và mã CN đã đọc nếu có.
2. Upload MP4 ≤50 MB, ≤30 giây, tối đa 1920×1080. Chỉ Admin có phiên hợp lệ được upload; video giữ riêng và ghi SHA-256.
3. Worker trích xuất DCT từ tối đa 16 khung hình, kiểm tra domain/CRC, tìm mã recipient trong database.
4. Xem kết quả, mã, tài khoản tương ứng và giới hạn. Mẫu không có mã hợp lệ trả về không đủ dữ liệu; không suy đoán người dùng.
5. Viết kết luận và đóng hồ sơ. Mẫu bất biến: muốn phân tích file khác phải tạo hồ sơ mới.

Mã CN/overlay, fingerprint nhúng và owner watermark khác nhau. Fingerprint có thể bị phá hoặc giả mạo; đối chiếu không tự chứng minh hành vi phát tán.

Để demo có mẫu thử rõ ràng, sau khi có một fingerprint READY chạy:

```powershell
node node_modules/tsx/dist/cli.mjs scripts/export-research.ts
```

Script xuất mẫu nghiên cứu vào `.runtime/research-demo`, chỉ dành cho thí nghiệm có kiểm soát. Mẫu rõ không có route public. Đọc `.runtime/research-demo/README.md` để biết mã/người nhận, rồi chọn file qua giao diện điều tra.

## 3. Watermark Lab

Nhập chủ sở hữu và chạy DCT. Worker tạo ảnh mẫu có texture, nhúng mã owner, tính PSNR/SSIM, trích xuất trước/sau JPEG Q50, resize 50% và crop 10%. Bấm **Xem từng phép thử** để thấy cả phép thử thất bại. DWT được so sánh trong nghiên cứu; bản chạy thực dùng DCT.

Thí nghiệm này không thay đổi kho phim và không coi owner watermark là nhận dạng người xem.

## 4. Security Assessment

Nhập báo cáo chuẩn qua UI, hoặc chuẩn hóa kết quả thật bằng CLI:

```powershell
node node_modules/tsx/dist/cli.mjs scripts/import-security-report.ts integration docs/evidence/integration.json --import
node node_modules/tsx/dist/cli.mjs scripts/import-security-report.ts integration docs/evidence/advanced-security.json --import
node node_modules/tsx/dist/cli.mjs scripts/import-security-report.ts playwright docs/evidence/playwright.json --import
node node_modules/tsx/dist/cli.mjs scripts/import-security-report.ts jest docs/evidence/jest.json --import
```

Output chuẩn hóa nằm trong `docs/evidence/reports/`. Adapter hỗ trợ `audit`, `zap`, `normalized`. Adapter ZAP chỉ nhập báo cáo localhost; không tự chạy scanner. Burp/Postman có thể xuất dữ liệu theo schema chuẩn. [Định dạng](REPORT_FORMAT.md).

Case có key ổn định; mỗi report giữ một result/case. Dashboard lấy result có thời điểm kiểm thử mới nhất, không cộng lượt nhập trùng thành nhiều case. Report trùng nội dung bị từ chối. Phát hiện có mức Critical/High/Medium/Low, mô tả, bằng chứng, khắc phục và trạng thái. FIXED yêu cầu result PASS mới hơn và cùng module; người quản trị vẫn phải kiểm tra case thực sự liên quan.

## 5. Security Monitoring

Xem NEW_DEVICE, LOGIN_FAILED, LOGIN_BURST, MFA_DENIED, LICENSE_DENIED, MEDIA_HOTLINK_DENIED và sự kiện nghiên cứu. Từ 5 lần đăng nhập sai trong 10 phút từ một dấu mạng tạo cảnh báo. Admin có thể đánh dấu đã xem xét, có audit. Không suy diễn cảnh báo thành vụ xâm nhập.

## Công cụ cần cho P2

```powershell
python -m pip install -r research/requirements.txt
python -c "import cv2,numpy; print(cv2.__version__,numpy.__version__)"
```

Có thể đặt `PYTHON_PATH` trong `.env` tới Python riêng. Worker cũng cần FFmpeg, ffprobe và Packager như pipeline cũ. Health: http://localhost:4001. Bộ test nâng cao dùng PostgreSQL queue thật; Docker/Redis/MinIO chưa kiểm chứng.
