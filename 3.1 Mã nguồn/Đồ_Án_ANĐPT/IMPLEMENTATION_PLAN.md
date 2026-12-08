# ComNgon — kế hoạch thực hiện

Các ô chỉ được đánh dấu khi có bằng chứng chạy kiểm tra.

Các số lượng bên dưới ghi mốc triển khai ban đầu. Trạng thái rà soát hiện tại và những phần chưa xác minh nằm trong [FINAL_AUDIT.md](docs/FINAL_AUDIT.md); không dùng số lượng của mốc cũ làm tổng kiểm thử hiện tại.

- [x] Phase 0: clip tự tạo 12 giây; FFmpeg 480p/720p; Shaka Packager CENC từ giây đầu; kiểm tra không key/sai key/đúng key.
- [x] Phase 1: monorepo, Prisma/PostgreSQL, NestJS, hai Next.js portal, cookie session, RBAC; migration 22 bảng.
- [x] Phase 2: phim/mùa/tập, upload riêng tư, worker, kiểm tra và publish; browser E2E toàn luồng.
- [x] Phase 3: catalog, chi tiết, tìm kiếm, yêu thích, lịch sử, responsive; VI/EN, ảnh desktop/mobile.
- [x] Phase 4: yêu cầu/duyệt/từ chối, mã/QR, transaction, thu hồi, thông báo; race/replay được kiểm thử.
- [x] Phase 5: phiên phát, media gateway, license theo KID, Shaka/EME; phát video mã hóa thực tế.
- [x] Phase 6: TOTP, watermark, audit, giới hạn phiên, rate limit; kiểm tra MFA, IDOR, CSRF, inactivity.
- [x] Phase 7 local: 3 unit, 40 integration/security, 5 E2E; build hai web/backend; tài liệu vận hành/bảo vệ đồ án.

## Kiểm chứng triển khai bên ngoài máy local

### Cập nhật QR và liên kết đề tài — 28/11/2026

- [x] Phân biệt QR kích hoạt, QR Authenticator và nghiệp vụ thanh toán chưa triển khai.
- [x] Camera bật theo thao tác; đọc ảnh QR trong trình duyệt; giữ phạm vi phim và xác nhận trước redeem.
- [x] Dừng camera khi đóng, kể cả trường hợp cấp quyền chậm; kiểm thử stream giả bằng Chromium.
- [x] User thiết lập Authenticator và thấy trạng thái đã bật; MFA không tự cấp quyền phim.
- [x] Giải thích vai trò đề tài 8/10/11/12 trong từng tab Security Center; bảng chỉ rõ DRM trong pipeline/media/license/player.

### Phần cần kiểm chứng ngoài máy

- [ ] Chạy Docker Compose với Redis/BullMQ, MinIO và Nginx.
- [ ] HTTPS/domain thật, secure cookie, SMTP bên ngoài, backup/restore.
- [ ] ZAP baseline và đánh giá tải; kiểm thử trình duyệt/thiết bị bổ sung.
- [ ] Quét QR bằng camera vật lý.

Chi tiết bằng chứng và giới hạn được ghi trong `docs/VERIFICATION.md`.

## Mở rộng Advanced Security — 27/11/2026

- [x] Đọc yêu cầu mở rộng, đối chiếu kiến trúc và chạy lại 40 kiểm tra P0.
- [x] Identity & Access: thiết bị, phiên gắn thiết bị, vai trò, MFA enrollment, policy concurrency, sự kiện bất thường.
- [x] Security Assessment: import kết quả thực, case/result, vulnerability lifecycle và retest; không sinh số liệu quét.
- [x] Content Tracing: tra cứu session fingerprint, điều tra, upload mẫu, đối chiếu mã nhúng.
- [x] P2: fingerprint DCT cho clip demo riêng người nhận; mã hóa và phát qua cùng media/license gateway.
- [x] Watermark lab: owner watermark DCT, PSNR/SSIM, thử nén/resize/crop; ghi cả thất bại.
- [x] Admin Security Center: Identity, Tracing, Watermark, Assessment, Monitoring.
- [x] Migration 32 bảng, regression/bảo mật/browser tests, cập nhật tài liệu và giới hạn.
- [x] Launcher `START_COMNGON.cmd`, hướng dẫn `START_HERE.md`, bản đồ `docs/INDEX.md` và tài liệu nâng cao theo nhóm.

P2 hoàn thành ở mức thí nghiệm đã đo, không đạt độ bền với mọi biến đổi: ảnh nhận dạng 3/4, video 1/4 phép thử trong báo cáo đã lưu. Keycloak/DWT chỉ nghiên cứu phương án; không đánh dấu là đã triển khai. Chi tiết: `docs/security/VERIFICATION.md`.
