# Mô hình bảo mật và giới hạn

**Bản demo cục bộ (28/11/2026):** chủ máy yêu cầu `user1 / 123456` và `admin / 123456`. Alias chỉ hoạt động khi `DEMO_SIMPLE_LOGIN=true`; API không khởi động ở production khi bật cờ này. Đăng ký mới vẫn yêu cầu mật khẩu 10 ký tự. Trước production phải đổi mật khẩu seed và tắt cờ. Theo yêu cầu ngày 07/12/2026, Admin đăng nhập bằng mật khẩu, không bắt buộc Google Authenticator kể cả tài khoản đã đăng ký. Không đánh dấu giả phiên Admin là đã xác thực TOTP. MFA của User đã bật vẫn bắt buộc; chính sách nâng vai trò tài khoản vẫn giữ nguyên.

User dùng cookie `cn_session`, Admin dùng `cn_admin_session`. Proxy của từng Next app gắn định danh cổng trên request API; Nest vẫn kiểm tra vai trò và hiệu lực phiên cho từng yêu cầu; MFA áp dụng cho User đã bật. `ADMIN_ORIGIN` dùng cho API client truy cập trực tiếp, không thay thế quyền quản trị. Bộ lọc log che cả hai loại cookie. Xem [hướng dẫn kiểm chứng DRM](docs/security/DRM_DEMO.md).

## Tài sản cần bảo vệ

**Giới hạn tốc độ local:** bộ giới hạn dùng IP kết nối trực tiếp (`socket.remoteAddress`, có gom nhóm IPv6), không dùng `X-Forwarded-For`/`Forwarded` do client gửi để chọn bộ đếm. Người dùng đi qua cùng Next proxy dùng chung bộ đếm. Cấu hình này dành cho máy demo; triển khai nhiều người dùng cần thiết kế và kiểm thử chuỗi proxy tin cậy cùng kho rate limit dùng chung, không bật `trust proxy=true` tùy ý. Kiểm thử đơn vị xác nhận giả mạo header không đổi bộ đếm.

Activation QR chỉ chấp nhận mã ComNgon đúng định dạng hoặc URL `/activate` cùng origin; không điều hướng đến URL tùy ý. QR `otpauth:` được nhận diện là MFA và bị từ chối tại bộ kích hoạt. Scan không redeem tự động; xác nhận mới gọi transaction cấp quyền và tiêu thụ lượt. Khi quét từ trang phim, `movieId` tiếp tục được kiểm tra trên server. File QR chỉ được đọc tại trình duyệt, tối đa 5 MB, PNG/JPEG/WebP. TOTP không thay thế entitlement hoặc chứng từ thanh toán.

Mật khẩu, phiên đăng nhập, TOTP seed, khóa DRM, video gốc, license, mã kích hoạt, quyền xem và nhật ký quản trị.

## Ranh giới tin cậy

Trình duyệt là môi trường không tin cậy. Role, quyền, thời hạn, KID và trạng thái published luôn được xác định tại API. Kho lưu trữ riêng không có đường dẫn public. Chỉ API có thể đọc nội dung và cấp quyền truy cập.

| Rủi ro              | Biện pháp                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Chiếm tài khoản     | bcrypt cost 12, login/MFA rate limit, cookie HttpOnly/SameSite, thu hồi session                  |
| CSRF                | Origin allowlist bắt buộc + token gắn session cho mutation, gồm license/upload                   |
| XSS                 | React escaping, không dangerouslySetInnerHTML, URL ảnh chỉ HTTPS hoặc /art, security headers     |
| BOLA/IDOR           | Chủ phiên + entitlement + episode + KID; kiểm tra lại media/heartbeat/license                    |
| Broken admin access | Role ADMIN và phiên hợp lệ tại middleware trước upload, tiếp tục kiểm tra tại controller          |
| Dùng trùng mã       | 192-bit token, chỉ lưu SHA-256, Serializable transaction, update có điều kiện, unique redemption |
| Lặp request/duyệt   | Partial unique PENDING, transaction, review chỉ khi PENDING                                      |
| Lộ khóa             | AES-256-GCM at rest; master riêng; không raw key trong source/log/UI/manifest/URL                |
| Direct media access | Cookie + HMAC 5 phút + chủ phiên + quyền hiện tại trên cả MPD và segment                         |
| Command injection   | spawn argument arrays, shell:false, tên output cố định/UUID, không ghép shell                    |
| Upload độc hại      | Admin trước Multer, MIME + magic + ffprobe, 500 MB, giới hạn thời gian process                   |
| Phát đồng thời      | Transaction đếm phiên live, giới hạn mặc định 2, heartbeat 15 giây                               |
| Truy vết            | Watermark giả danh theo phiên và audit; không hiện email/IP trên video                           |

## Điều kiện vận hành

- Ngoài localhost phải dùng HTTPS, `COOKIE_SECURE=true`, ALLOWED_ORIGINS đúng hostname; không dùng wildcard.
- `.env`, `.runtime` và `.tools` không commit. Backup database phải kèm phương án bảo quản master key ở kho secret riêng.
- PostgreSQL, Redis và MinIO nằm trên mạng nội bộ. Không public MinIO console/bucket; không phục vụ thư mục `sources` qua Nginx.
- Giới hạn truy cập OS và process worker: giao diện dòng lệnh Shaka nhận raw key qua argument, người có quyền đọc process trên máy chủ có thể thấy key. Không chạy worker trên host dùng chung không tin cậy.
- Log lỗi không in FFmpeg/Packager command hoặc stderr chứa khóa. API không trả stack trace.
- Reverse proxy phải giữ Origin, cookie, X-CSRF-Token và X-Media-Token. Media không cache công khai.
- Đặt SMTP phù hợp khi triển khai. Không cấu hình SMTP ở local thì reset link chỉ ghi vào `.runtime/mail`, không trả token qua API.

## Giới hạn đã biết

ClearKey là DRM học tập, không có mức bảo vệ của Widevine/FairPlay/PlayReady. Người dùng kiểm soát máy và trình duyệt có thể trích xuất key hoặc ghi hình. Không thể thu hồi key đã bị lấy, video đã tải hoặc buffer đã giải mã.

Watermark HTML chỉ có tác dụng răn đe và hỗ trợ đối chiếu; có thể bị xóa/giả mạo. Không gọi đây là forensic watermarking hoặc bằng chứng chắc chắn về phát tán.

Rate limit hiện dùng bộ nhớ của một API process, phù hợp modular monolith một instance. Khi scale nhiều API phải dùng shared store. Dữ liệu upload/read object có thể được buffer trong RAM; cần streaming và quota lớn hơn cho môi trường tải cao. Queue/database local phục vụ demo, cấu hình Redis/MinIO Docker cần kiểm thử triển khai riêng. Chưa có WAF, KMS/HSM, antivirus sandbox, signed audit chain, backup automation hoặc penetration test độc lập.

## Kiểm thử

`tests/integration.ts` kiểm tra quyền, IDOR/KID, CSRF, media token hết hạn, concurrent redemption, replay, thu hồi, publish và key exposure. `scripts/drm-proof.ts` kiểm tra ciphertext không key/khóa sai/khóa đúng. Playwright xác minh cấp quyền, EME playback, watermark, thu hồi, upload/worker/publish và responsive.

`infrastructure/zap.sh` cung cấp lệnh ZAP baseline cho môi trường ComNgon do bạn sở hữu. Chưa chạy ZAP tại máy này vì không có Docker. Báo cáo chi tiết ở `docs/VERIFICATION.md`; không coi việc có script là kiểm thử đã đạt.

## Threat model mở rộng

| Rủi ro                        | Biện pháp hiện có                                                                                       | Giới hạn                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Bypass MFA của USER đã enroll | Từ chối mọi endpoint trừ me/mfa/logout khi pending                                                      | Chưa có recovery codes/reset MFA self-service                                      |
| Mất session trên thiết bị     | Cookie device ngẫu nhiên, hash DB, session/playback liên kết, thu hồi kiểm tra mỗi request              | Xóa cookie có thể tạo device ID mới; không phải dấu phần cứng                      |
| Nâng vai trò                  | Chỉ ADMIN; target phải enroll MFA; thu hồi phiên; chặn tự đổi vai trò và mất Admin cuối             | Hai vai trò cố định, không policy engine tùy chỉnh                                 |
| Hotlink/media abuse           | Cookie + HMAC + entitlement/KID như cũ; chặn cross-site Fetch Metadata/Origin, rate 600 request/phút/IP | HTTP client có thể giả header; đây chỉ lớp bổ sung, authorization mới là ranh giới |
| Rò rỉ bản cá nhân hóa         | Variant khóa riêng, binding user/episode/session, kiểm tra revoked                                      | ClearKey vẫn có thể bị lấy key; không truy vết chống thông đồng                    |
| Giả mạo fingerprint           | CRC/domain + đối chiếu DB + hồ sơ bằng chứng                                                            | CRC không MAC; vị trí DCT công khai nên mã có thể bị giả mạo                       |
| File điều tra độc hại         | Admin + phiên + CSRF trước Multer, 50 MB, MP4 magic, ffprobe ≤30s/1080p; fixed paths; spawn không shell            | Codec chạy trên host, chưa sandbox/antivirus; nên cô lập worker production         |
| Report chứa secret/XSS        | Field whitelist, lọc secret phổ biến, React escaping, không raw HTML, không fetch URL                   | Không phải DLP tổng quát; phải rà soát báo cáo thủ công                            |
| Báo cáo giả / sai retest      | Ghi nguồn/người nhập/digest; FIXED đòi PASS mới hơn cùng module                                         | Chưa ký số report; Admin phải đối chiếu retest đúng finding                        |
| Đăng nhập bất thường          | LOGIN_BURST sau 5 failures/10 phút; IP HMAC; acknowledgement audit                                      | Proxy chưa trusted nên có thể gom người dùng cùng proxy; không kết luận compromise |

MFA secret tiếp tục AES-GCM; QR enrollment trả đúng user vừa xác minh password để cấu hình Authenticator, không đưa vào log. Fingerprint keys chỉ xuất hiện ở license được phép; video/sample nghiên cứu rõ ở private storage để đánh giá, không có route public.

Các danh sách Security Center bị giới hạn server (100/200/500 tùy loại), có phân trang phía UI trên tập dữ liệu đã tải. Event/assessment ingestion cần retention và shared rate limiting nếu triển khai lớn. Không có job chạy ZAP/Burp từ browser; module chỉ nhận kết quả kiểm thử được phép.

## Tài liệu kỹ thuật gốc

### Phiên trình diễn DRM trong Admin

Phiên thử dùng tài khoản USER riêng, chỉ được gọi playback/media/license cho tập đã chọn, không được dùng preview Admin. Token chỉ giữ trong bộ nhớ, hết hạn sau 20 phút; API vẫn kiểm tra quyền, phiên, tập và KID. Địa chỉ `drm-lab-…@example.test` không được đăng ký hoặc đăng nhập bằng mật khẩu. Nếu địa chỉ nội bộ đã thuộc tài khoản không có dấu vết tạo lab của Admin tương ứng, hệ thống từ chối sử dụng tài khoản đó. Lọc báo cáo che thêm X-DRM-Lab, labCsrf, mediaToken, TOTP và trường khóa JWK; vẫn cần kiểm tra báo cáo thủ công trước khi chia sẻ.

- [Shaka encryption options](https://shaka-project.github.io/shaka-packager/html/tutorials/drm.html) — clear lead mặc định 5 giây; ComNgon đặt 0.
- [Shaka Player DRM configuration](https://shaka-project.github.io/shaka-player/docs/api/tutorial-drm-config.html).
- [NestJS file upload](https://docs.nestjs.com/techniques/file-upload).
- [BullMQ workers](https://docs.bullmq.io/guide/workers).

## Chế độ video không DRM (07/12/2026)

Movie.drmEnabled là lựa chọn khi tạo phim; VideoAsset chụp lại lựa chọn tại upload trong transaction Serializable. Cấm thay đổi chế độ phim khi đã có asset, tránh gắn nhãn sai. Asset cũ mặc định true. Chế độ false đóng gói DASH rõ, không tạo DrmKey, từ chối endpoint license, không tạo fingerprint DRM. Media của cả hai chế độ vẫn qua xác thực account/session/entitlement và token media; không công khai video gốc. Video rõ có thể giải mã độc lập nếu người có quyền đã lấy được segment: không mô tả nó là mã hóa hoặc DRM. Quyền truy cập không thay thế mã hóa.
