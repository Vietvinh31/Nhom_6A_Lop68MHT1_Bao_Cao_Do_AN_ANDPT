# Kiểm chứng Advanced Security

**Cập nhật 28/11/2026:** [báo cáo sửa đăng nhập/QR/DRM](USABILITY_VERIFICATION.md). Bộ browser hiện có 10 luồng đạt; các nhóm API trong báo cáo này đã chạy hồi quy lại đạt.

Ngày kiểm tra: **27/11/2026, Asia/Ho_Chi_Minh**. Kết quả từ ứng dụng local, PostgreSQL thật và Chromium; không mô phỏng số liệu quét.

## Phần đã thực hiện

| Hạng mục                            | Kết quả                                             | Bằng chứng                                                       |
| ----------------------------------- | --------------------------------------------------- | ---------------------------------------------------------------- |
| P0 hồi quy                          | 40/40 PASS sau mở rộng                              | [integration.json](../evidence/integration.json)                 |
| Advanced API/IAM/tracing/DCT        | 21/21 PASS                                          | [advanced-security.json](../evidence/advanced-security.json)     |
| Assessment/hardening                | 6/6 PASS                                            | [assessment-security.json](../evidence/assessment-security.json) |
| Jest                                | 3/3 PASS                                            | [jest.json](../evidence/jest.json)                               |
| Typecheck 3 project + ESLint        | PASS                                                | `node scripts/checks.mjs`                                        |
| Production build backend/User/Admin | PASS                                                | `node scripts/checks.mjs --build`                                |
| Migration trên database mới         | 3 migrations, 32 bảng, PASS                         | [migration.json](../evidence/migration.json)                     |
| E2E                                 | **8/8 PASS**, khoảng 1 phút 49 giây                 | [playwright.json](../evidence/playwright.json)                   |
| Launcher Windows                    | Chạy thành công, tái sử dụng service đang hoạt động | `powershell -File scripts/start-local.ps1`                       |

Browser suite gồm 8 luồng: 5 luồng cũ; navigation/import/owner lab; phát bản fingerprint + upload điều tra; stored XSS được render như text. Test API mới kiểm tra từ chối USER/anonymous, MFA enrollment/pending MFA, thay vai trò và thu hồi session, IDOR thiết bị, policy concurrency, anti-hotlink, report redaction/duplicate/scope/time, variant KID isolation, nhận dạng mẫu và mẫu đối chứng, thu hồi variant. Hardening kiểm tra SQL metacharacters, upload sai signature, vulnerability lifecycle và cảnh báo đăng nhập.

Các finding giả lập chỉ dùng kiểm tra workflow được đánh dấu CONTROLLED FIXTURE và xóa đúng các hàng đó sau test; không để lại như lỗ hổng do scanner tìm thấy. Hồ sơ điều tra thử có ghi rõ thí nghiệm có kiểm soát.

## P2 — kết quả thực, bao gồm thất bại

### Owner watermark trên ảnh

Một ảnh tổng hợp có texture và chữ, packet owner ngẫu nhiên, DCT strength 32:

- Original: nhận dạng đúng.
- JPEG Q50: nhận dạng đúng.
- Resize 50%: nhận dạng đúng.
- Crop khoảng 10%: **không nhận dạng được**.
- Tỷ lệ 3/4 phép thử. PSNR trước biến đổi khoảng **39.4 dB**, SSIM khoảng **0.947**; giá trị chính xác trong JSON.

[watermark-research.json](../evidence/watermark-research.json) · [ảnh gốc](../evidence/watermark-original.png) · [ảnh có dấu](../evidence/watermark-watermarked.png).

### Recipient fingerprint trong video

Clip tự tạo 12 giây / 288 frame. Nhúng trước khi mã hóa:

- H.264 CRF20, 480p: nhận dạng đúng mã.
- Tái nén CRF32: **không nhận dạng được** trong lượt đo đã lưu.
- Resize 360p + CRF32: **không nhận dạng được**.
- Crop 10% + CRF32: **không nhận dạng được**.
- Tỷ lệ 1/4 phép thử; PSNR frame trước H.264 khoảng **42.66 dB**, SSIM **0.972**.
- CENC: decode không key bị từ chối; đúng key thành công. Shaka đã phát bản cá nhân hóa thật, currentTime tăng qua 2 giây.
- Upload bản H.264 CRF20 đối chiếu đúng recipient; upload clip gốc không có dấu trả không có đối chiếu.

[fingerprint-research.json](../evidence/fingerprint-research.json). Mã/ảnh khác có thể cho kết quả khác; đây là số đo trên bộ mẫu nhỏ, không xác suất thành công tổng quát. Điều kiện đo xem [RESEARCH](RESEARCH.md).

## Ảnh giao diện

- [Identity desktop](../evidence/security-identity-desktop.png)
- [Assessment](../evidence/security-assessment-desktop.png)
- [Watermark lab](../evidence/security-watermark-desktop.png)
- [Security mobile](../evidence/security-mobile.png)
- [Player bản fingerprint](../evidence/fingerprint-player.png)
- [Đối chiếu điều tra](../evidence/tracing-match.png)

## Chưa thực hiện / chưa chứng minh

- Chưa triển khai Keycloak hoặc DWT; đã nghiên cứu phương án và tài liệu chính thức.
- Chưa chạy ZAP/Burp/Postman trực tiếp, Docker/Redis/MinIO, TLS domain thật, tải lớn hoặc camera vật lý. Adapter nhập báo cáo không có nghĩa đã chạy các công cụ đó.
- Chưa chống rotation, collusion, quay màn hình, watermark forgery hoặc arbitrary crop. Thử nghiệm video cho thấy tái nén mạnh có thể phá mã.
- Chưa có MFA recovery code/reset flow, phần cứng device fingerprint, signed evidence chain, antivirus/sandbox cho codec hay retention tự động.
- Bộ lọc evidence không bảo đảm nhận diện mọi loại secret; người nhập vẫn phải rà soát. Metadata/admin logs chứa thông tin demo và cần giới hạn người truy cập.
- Bảng Admin tải tập bản ghi có giới hạn và phân trang UI, chưa có server pagination tổng quát. New security screens ưu tiên tiếng Việt; English chưa phủ mọi câu mới.
- npm audit chỉ đánh giá dependency Node production tại thời điểm quét; chưa có audit độc lập cho Python/native binaries.

## Chạy lại

```powershell
node scripts/checks.mjs --build
node node_modules/tsx/dist/cli.mjs tests/integration.ts
node node_modules/tsx/dist/cli.mjs tests/advanced-security.ts
node node_modules/tsx/dist/cli.mjs tests/assessment-security.ts
node node_modules/playwright/cli.js test
node scripts/check-migration.mjs
```

Chạy các suite mutation tuần tự để thay policy không ảnh hưởng test browser khác. Research worker cần Python; advanced suite có thể mất 1–3 phút. Auth rate limit vẫn hoạt động khi chạy test, tránh lặp nhiều suite đăng nhập trong một phút.
