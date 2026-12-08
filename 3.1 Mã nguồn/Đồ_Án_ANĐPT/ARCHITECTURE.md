# Kiến trúc ComNgon

ComNgon là modular monolith dùng NestJS và một worker riêng. Hai ứng dụng Next.js chia sẻ database, bộ UI và API; phân quyền được kiểm tra tại backend, không phụ thuộc đường dẫn giao diện.

Luồng QR được tách thành hai mục: activation QR đọc tại trình duyệt bằng camera/ảnh rồi người dùng xác nhận redeem theo đúng phim; TOTP QR tạo sau bước kiểm tra mật khẩu để đăng ký Authenticator. TOTP không tự cấp entitlement và không xử lý thanh toán. Camera chỉ khởi động qua thao tác rõ ràng; lifecycle chờ khởi tạo kết thúc và giữ tham chiếu node sở hữu stream để dừng cả khi hộp thoại đã unmount. Chi tiết áp dụng DRM: [hướng dẫn demo](docs/security/DRM_DEMO.md).

```mermaid
flowchart LR
 U[User Next.js :3000] --> G[Same-origin API proxy]
 A[Admin Next.js :3001] --> G
 G --> API[NestJS :4000]
 API --> PG[(PostgreSQL / Prisma)]
 API --> Q[(Redis / BullMQ)]
 Q --> W[Video worker]
 W --> F[FFmpeg 480p / 720p]
 F --> P[Shaka Packager CENC]
 P --> S[(Private storage)]
 API --> S
 API --> L[ClearKey license]
 L --> E[Browser EME / CDM]
```

## Hai cấu hình chạy

| Thành phần | Local Windows đã kiểm thử                                       | Docker Compose                            |
| ---------- | --------------------------------------------------------------- | ----------------------------------------- |
| Database   | PostgreSQL 17.7 thật, gói embedded-postgres chỉ cung cấp binary | PostgreSQL 17                             |
| Queue      | Job table PostgreSQL, worker claim có điều kiện                 | Redis 7.4 + BullMQ                        |
| Storage    | Thư mục riêng `.runtime/storage`, không phục vụ static          | MinIO bucket riêng, không mở port ra host |
| Frontend   | Next.js User :3000 / Admin :3001                                | Next.js sau Nginx :8080 / :8081           |
| DRM        | FFmpeg + Shaka Packager 3.9.3 + Shaka Player                    | Cùng pipeline, binary Linux               |

Local mode không phải mock backend, database in-memory hoặc giả tiến độ. Cả hai queue gọi cùng `processVideo`, cùng schema, policy và media gateway. Tính năng Redis/MinIO có mã adapter và cấu hình nhưng cần kiểm tra riêng trên môi trường Docker.

Upload video và mẫu điều tra ở cổng Admin dùng Node Route Handler riêng, không đi qua body clone 10 MB của Next Proxy. Handler kiểm tra phiên Admin/CSRF rồi chuyển tiếp multipart dạng stream; API Nest kiểm tra lại quyền và giới hạn file 500 MB (video) hoặc 50 MB (điều tra). Các API khác vẫn dùng proxy có định danh cổng. Limit body chuyển tiếp cho phép thêm 1 MB multipart overhead; giới hạn file thật vẫn do Multer áp dụng.

Kho local nhận file bằng copy trên filesystem; kiểm tra chữ ký đầu file chỉ đọc 16 byte. Adapter S3 dùng file stream, chưa được xác minh lại trên MinIO trong vòng sửa upload local này. Không lưu binary video trong PostgreSQL; `VideoAsset.sourcePath` và `mediaPrefix` liên kết metadata với kho riêng.

## Module và dữ liệu

- `auth.controller`: bcrypt, cookie opaque session, CSRF, TOTP một lần mỗi chu kỳ, password reset.
- `catalog.controller`: catalog phát hành, tìm kiếm, genres, favorites, watch history, notifications.
- `access.controller`: yêu cầu, kích hoạt transaction và quyền theo bộ phim.
- `admin.controller`: metadata, mùa/tập, upload, publish, approval, mã/QR, quyền, tài khoản, logs.
- `playback.controller`: phiên xem, manifest/segment gateway, license kiểm tra từng KID.
- `video-worker`: probe, transcode, packager, kiểm tra giải mã, upload media riêng tư.

`packages/database/schema.prisma` là nguồn schema. Migration ban đầu tạo 22 bảng nền tảng. Advanced Security bổ sung 10 bảng thành **32 bảng**: UserDevice, SecurityPolicy, FingerprintRecord, WatermarkRecord, TracingInvestigation, SecurityReport, SecurityTestCase, SecurityTestResult, VulnerabilityReport, SecurityEvent. MFA tiếp tục dùng dữ liệu mã hóa trong User, không tạo bảng trùng. Migration thứ ba thêm CHECK policy và partial unique PENDING (idempotent với setup cũ).

Request và Entitlement tách biệt. Request APPROVED không tự đủ để phát; mỗi lần đều đọc Entitlement hiện tại. Nguồn quyền ADMIN, REQUEST hoặc CODE được lưu để đối chiếu.

## Luồng phát

1. Cookie `cn_session` chứa token ngẫu nhiên; database chỉ giữ SHA-256 token.
2. User POST `/playback` với episode ID; backend kiểm tra account, published, entitlement, thời hạn và giới hạn phiên.
3. Server cấp mã phiên giả danh và token HMAC có TTL 5 phút, ràng buộc session.
4. Shaka tải MPD và các segment bằng `X-Media-Token`. Mọi tài nguyên vẫn cần cookie của chủ phiên và quyền hiện tại.
5. EME gửi KID tới `/drm/clearkey/license`; request phải có cookie, CSRF và `X-Playback-Session`.
6. Mọi KID phải thuộc chính asset của phiên. Trả JWK `oct` và `no-store`.
7. Heartbeat 15 giây lưu vị trí, làm mới media token và kiểm tra thu hồi. Watermark thay vị trí cùng chu kỳ.
8. Thu hồi quyền vô hiệu hóa phiên. Buffer/khóa đã được trình duyệt nhận không thể thu hồi bằng ClearKey.

Phiên không heartbeat trong 90 giây không thể tiếp tục lấy media/license hoặc làm mới token; người dùng cần mở phiên mới. Các phiên này không chiếm giới hạn hai phiên đồng thời.

## Mã hóa và xử lý

- Original nằm dưới `sources/`, output mã hóa dưới `encrypted/<assetId>/`.
- Probe từ nội dung thực, giới hạn thời lượng 6 giờ, file tối đa 500 MB.
- Không upscale: tạo 480p/720p khi nguồn đủ cao; nguồn nhỏ giữ kích thước chẵn phù hợp.
- Một key 16 byte và KID 16 byte ngẫu nhiên cho mỗi asset; các rendition/audio của asset cùng key.
- `--protection_scheme cenc --clear_lead 0`: không để phần đầu clip ở dạng rõ.
- Key mã hóa AES-256-GCM bằng MASTER_KEY nằm ngoài database.
- Kiểm tra đầu ra: MPD có CENC, không chứa raw key; thử decode không key phải lỗi và đúng key phải thành công.
- READY khác với VERIFIED. Admin phải preview nhận license, xác nhận kiểm tra, rồi mới publish mọi tập.
- Worker lỗi để FAILED và thông báo mã lỗi gọn, không đưa command line/key vào log. UI có retry.

## Advanced Security

```mermaid
flowchart LR
  I[Identity / thiết bị / MFA] --> P[Playback + entitlement]
  D[Clip demo riêng người nhận] --> E[DCT embed]
  E --> C[CENC key riêng]
  C --> P
  P --> M[Media + license gateway]
  U[Mẫu nghi ngờ được phép] --> X[DCT extraction]
  X --> F[Đối chiếu fingerprint / hồ sơ]
  T[Test thực tế] --> R[Report / case / result]
  R --> V[Finding / remediation / retest]
```

`security.controller` gom API Admin theo `/admin/security`: identity, policy, roles, devices/sessions, tracing/investigations, watermarks, assessment/vulnerabilities và monitoring. User có `/auth/devices` và MFA enroll/confirm. Session gắn UserDevice; playback mới gắn loginSession để thu hồi đi xuyên tới media/license.

Research queue dùng các bản ghi QUEUED/PROCESSING có claim có điều kiện, heartbeat và stale detection. Cùng process worker chạy video queue và research loop, mỗi loop xử lý một tác vụ tại một thời điểm. Python/OpenCV thực hiện DCT; FFmpeg/Packager mã hóa bản riêng. FingerprintRecord giữ key AES-GCM và KID riêng; API select rõ field để không lộ key/path qua Admin metadata. Variant chỉ được chọn khi user/episode khớp và READY, không revoked.

Điều tra chỉ upload file nội bộ, không fetch URL. SHA-256 được ghi, file giữ riêng, sample bất biến. Result ghi mã trích xuất và liên kết FingerprintRecord khi domain/CRC hợp lệ; không tự kết luận trách nhiệm người dùng. WatermarkRecord phục vụ owner-watermark ảnh mẫu, không ảnh hưởng kho phim.

SecurityReport lưu nguồn tool, thời điểm kiểm thử, digest và người nhập. TestCase tách Result để giữ lịch sử retest. VulnerabilityReport tham chiếu Result PASS khi FIXED. SecurityEvent là tín hiệu quy tắc, tách AuditLog hành động quản trị. Dữ liệu không tự tạo bằng random metrics.

Worker health tại :4001; launcher tránh mở thêm worker khi đã có listener. Local launcher chạy migrations trước service startup. Nghiên cứu DWT/Keycloak và đánh đổi: [RESEARCH.md](docs/security/RESEARCH.md).

## Thiết kế giao diện

Màu nền #0C0F14, surface #151922, cam #FF8A34, chữ #F5F5F5. Be Vietnam Pro được lưu cục bộ; Lora dùng cho tiêu đề poster. SVG bát cơm + đôi đũa + play dùng lại giữa hai portal. Tailwind CSS 4, Lucide, các primitive Button/Dialog theo cấu trúc shadcn/Radix. Có mobile sidebar, skeleton, empty/error state, toast và confirmation dialog.

Giao diện mặc định tiếng Việt, chuyển VI/EN cho User, Admin và xác thực bằng dictionary dùng chung. Lựa chọn lưu ở localStorage (chỉ preference, không chứa secret); metadata phim giữ nguyên ngôn ngữ nguồn.

## Quyết định và đánh đổi

- Prisma 6.19.3 được khóa để dùng API transaction ổn định; lockfile khóa toàn bộ dependency thực tế.
- Không dùng Sites hosting vì kiến trúc được yêu cầu cần process FFmpeg/Packager, TCP PostgreSQL/Redis và private storage riêng. Bản này phục vụ local/Docker.
- Không dùng tài khoản mặc định với mật khẩu cố định. Setup tạo secret ngẫu nhiên trong `.env` bị ignore.
- Local PostgreSQL lưu trong `.runtime/postgres`. Windows dùng SUBST alias trỏ vào chính workspace để binary nhận đường dẫn ASCII. Node local nằm tại `.tools/node`, thư mục tạm của launcher là `.runtime/tmp`; không còn tạo junction/data ở AppData.
- UI thống kê từ database, bao gồm hoạt động kiểm thử thực tế; không tạo số liệu hàng nghìn người dùng giả.
- Trình phát và quyền đã kiểm thử E2E trên Chromium; camera vật lý, Safari và Firefox chưa được xác minh.
