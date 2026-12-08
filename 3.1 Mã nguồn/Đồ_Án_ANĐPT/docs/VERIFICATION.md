## 07/12/2026 — Rà soát cuối toàn bộ local

Kết luận, đối chiếu đề tài 02, các sửa đổi và phần chưa xác minh: [FINAL_AUDIT.md](FINAL_AUDIT.md). Đây là kết quả local, không phải chứng nhận production. Các mục bên dưới giữ lịch sử, kể cả chính sách MFA và số lượng kiểm thử tại thời điểm cũ.

- `scripts/checks.mjs --build`: đạt typecheck backend/tests/User/Admin, ESLint, 5/5 Jest, backend và hai Next production builds. [Bản ghi](evidence/checks-final.json).
- `scripts/test-local.mjs`: cả 10 bước đạt; migration database mới 32 bảng; API integration 40/40, advanced 21/21, assessment 6/6, demo 6/6, permanent activation 10 nhóm, streaming upload 7/7; đối chứng DRM không khóa/sai khóa/đúng khóa đạt. [Báo cáo tổng](evidence/full-suite.json).
- Browser: **35/35 đạt, 0 thất bại, 0 bỏ qua, retries=0**, khoảng 8 phút; gồm upload thật tới publish, clear/DRM, phiên USER thử, chặn license/thu hồi, reset mật khẩu đồng thời, QR, ảnh kéo-thả, banner, theme và responsive. [Playwright](evidence/playwright.json).
- `npm audit` và `npm audit --omit=dev`: 0 vulnerability được báo cáo ở lockfile hiện tại. [Bản ghi](evidence/dependency-audit-final.json). Không thay thế pentest.
- Sửa hướng dẫn Admin MFA và giao diện DRM đã lỗi thời; cập nhật bốn bài E2E theo nhãn mới; mở rộng lọc credential trong bằng chứng; chặn phiên lab dùng nhầm tài khoản có sẵn. Thêm kiểm thử reset mật khẩu, chống chiếm tài khoản lab và redaction. Chi tiết lần lỗi và chạy lại trong báo cáo cuối.
- `git diff --check`, liên kết tài liệu đạt; yêu cầu gốc không thay đổi; file cấu hình/runtime riêng tư bị ignore, không được Git theo dõi. Không reset database/credential, không triển khai hay push GitHub.

## 07/12/2026 — Tinh gọn giao diện DRM

Gộp thành ba phần: video, kiểm tra mã hóa, thử quyền xem. Thu gọn thông tin đóng gói/KID/SHA-256 và nhật ký; bỏ đoạn hướng dẫn dài, thêm gợi ý theo trạng thái, chỉ hiện nút cấp/thu hồi hoặc chặn/cho phép phù hợp. Tìm kiếm tự mở kết quả nâng cao. Không sửa API, dữ liệu hay cơ chế DRM trong lần tinh gọn này.

Kiểm tra: checks.mjs --build đạt (types/lint/4 Jest/backend/hai web); Playwright workflow 2/2 đạt, drm-center chạy lại sau sửa mở kết quả tìm kiếm 3/3 đạt. Đã xem ảnh desktop và mobile 390px tại evidence/drm-compact-desktop.png và evidence/drm-compact-mobile.png. diff --check đạt. Không chạy lại toàn bộ full-suite hoặc xác minh production cho thay đổi giao diện này.

## 07/12/2026 — Quy trình DRM theo tập phim trong Admin

Đã bổ sung hồ sơ đầu vào/manifest/phân đoạn có SHA-256, giải mã đối chứng kèm khung hình thật, USER thử nghiệm riêng giới hạn 20 phút và một tập, cấp/thu hồi quyền, từ chối/cho phép license tại server, phát bằng Shaka và xuất nhật ký đã lọc. Hướng dẫn: [DRM_WORKFLOW.md](DRM_WORKFLOW.md). Kết quả kiểm thử và giới hạn: [báo cáo xác minh](evidence/drm-workflow-verification.md).

## 07/12/2026 — Kéo-thả ảnh bìa và ảnh nền từ máy

MovieForm dùng ArtworkPicker thay ô URL: chọn file hoặc kéo-thả, xem trước bằng object URL và thu hồi URL khi thay/unmount, thay/bỏ ảnh, giữ ảnh đã lưu khi sửa phim. Upload khi lưu phim; file lưu trong artwork/ và URL lưu ở Movie.poster/backdrop. API Admin kiểm tra session/role/CSRF trước multipart; tối đa 5 MB; sharp kiểm tra định dạng JPEG/PNG/WebP tĩnh và tối đa 25 triệu pixels, xoay theo orientation, resize <=2048px, re-encode WebP bỏ metadata. Endpoint ảnh công khai chỉ phục vụ UUID.webp từ artwork/, không truy cập video gốc. Dependency sharp 0.35.5 được khai báo trực tiếp (đã có trong lock từ Next).

Kết quả: scripts/checks.mjs --build PASS (types, lint, 4 Jest, backend và hai Next apps). Playwright artwork-upload + clear-video: 3/3 PASS. Artwork-upload chạy lại sau chỉnh CSS 1/1 PASS: chọn poster, kéo banner, persist/reload edit, ảnh đọc được qua User portal, metadata WebP không EXIF, chặn giả ảnh/SVG, >5MB, anonymous, User và CSRF sai, mobile không tràn. Typecheck/lint tests và git diff --check PASS. Đã xem ảnh artwork-upload-preview.png và artwork-upload-mobile.png; fixture là các mảng màu phục vụ kiểm thử. Không thay .env, không xóa dữ liệu cũ, không triển khai production.

## 07/12/2026 — Form phim rõ ràng và hai chế độ DRM/CLEAR

Form thêm/sửa phim tách ba phần, tự tạo slug, tự lấy ảnh từ video hoặc nhập ảnh HTTPS riêng, giải thích poster/banner. Mặc định Có DRM; Không DRM được xử lý thực sự thành clear DASH, không lưu khóa, không gọi license. Snapshot drmEnabled trên asset và chặn đổi mode phim sau upload trong transaction Serializable. Các phim/asset cũ mặc định true qua migration, không mã hóa lại hay xóa dữ liệu. Phát video rõ vẫn kiểm tra tài khoản/phiên/quyền/token; license từ chối clear asset. Preview rõ phải gửi heartbeat trước khi xác nhận kiểm tra. Giao diện player và quản lý tập hiển thị đúng chế độ.

Kết quả thực chạy local:
- scripts/checks.mjs --build PASS sau chỉnh sửa: typecheck backend/tests/User/Admin, ESLint, 4 Jest, backend và cả hai Next builds.
- tests/integration.ts 40/40 PASS; migration mới áp dụng trên database hiện có và scripts/check-migration.mjs PASS trên database sạch (6 migrations, 32 bảng).
- Playwright clear-video + home-preview + demo-usability: 4/4 PASS. Clear-video chạy lại sau hoàn thiện form/API: 2/2 PASS.
- Kiểm thử clear upload thật, worker READY, không DrmKey, manifest không ContentProtection, mode không đổi được sau upload, publication trước verify bị chặn; playback thật tăng currentTime với mediaKeys=null và không request license; không quyền/không đăng nhập bị chặn, thu hồi chặn media. Báo cáo docs/evidence/clear-video.json.
- Hồi quy DRM: upload/mã hóa mới, license ClearKey, phát phim sau redeem, kiểm chứng DRM, banner tự động đều PASS.
- Form ảnh riêng/tự động, radio mặc định DRM, responsive 390px không tràn PASS. Đã xem ảnh movie-form-desktop.png, movie-form-mobile.png, movie-form-clear.png trong docs/evidence.
- Typecheck/lint test bổ sung, git diff --check PASS. Chưa xác minh môi trường production; ClearKey vẫn là bảo vệ phục vụ giáo dục.

## 07/12/2026 — Mã kích hoạt vĩnh viễn

Admin có lựa chọn Có thời hạn / Vĩnh viễn. Loại vĩnh viễn gửi codeHours=null và entitlementDays=null; database lưu hạn mã và quyền xem NULL (không dùng ngày giả xa trong tương lai). Quyền cũ được giữ nguyên qua migration. Cấp thêm ngày không hạ quyền vĩnh viễn đang hoạt động. Danh sách mã, quyền xem và chi tiết phim hiển thị thời hạn tương ứng. Các truy vấn thống kê quyền cũng tính quyền không hết hạn.

Kiểm thử thực tế local:
- Migration 202612070001_permanent_activation áp dụng thành công trên database hiện có; scripts/check-migration.mjs PASS trên database mới 32 bảng.
- scripts/checks.mjs --build PASS: typecheck backend/tests/User/Admin, lint, 4 Jest, build backend và hai Next apps.
- tests/permanent-activation.ts PASS: 10 nhóm kiểm tra gồm tranh chấp mã một lượt, lưu NULL, kiểm tra năm 2100, thu hồi/start date, chống dùng lại, giữ quyền vĩnh viễn khi nhận mã ngắn hạn, catalog, media/license và chặn sau thu hồi, mã bị vô hiệu, số ngày không hợp lệ. Báo cáo docs/evidence/permanent-activation.json.
- tests/integration.ts 40/40 PASS.
- Playwright permanent-code.spec.ts 1/1 PASS: tạo qua web, QR, hiển thị không hết hạn/vĩnh viễn, mở lại form về mặc định có thời hạn. Lần đầu phát hiện nhãn select không đủ rõ cho truy vấn trợ năng; đã bổ sung aria-label và chạy lại PASS. Ảnh form đã kiểm tra tại docs/evidence/permanent-code-form.png.
- Typecheck tests, lint các file bổ sung và git diff --check PASS. Test permanent-activation được thêm vào runner test-local.

Chỉ xác minh local, chưa triển khai production. Không thay đổi khóa DRM, mật khẩu hoặc .env; không xóa dữ liệu người dùng.

## 07/12/2026 — Tinh gọn Dashboard Admin

Đưa thống kê lên hàng đầy đủ chiều rộng; thêm lối tắt quản lý phim, duyệt yêu cầu và DRM; thu gọn sidebar và danh sách hoạt động. Bỏ nhãn MFA verified sai, thanh dung lượng không có hạn mức, ô tìm kiếm trên các trang không dùng bộ lọc chung, ký hiệu phím tắt giả, chuông trùng lối vào yêu cầu, chú thích lặp và thanh tiến độ của video đã hoàn tất. Nút Làm mới hoạt động trên Dashboard. Không xóa tài khoản, phim hoặc dữ liệu kiểm thử trong database.

Kiểm thử: scripts/checks.mjs --build PASS (typecheck backend/tests/User/Admin, ESLint, 4 Jest, build backend và cả hai Next apps); smoke trình duyệt thực kiểm tra điều hướng, refresh, sáng/tối, mobile 390px và menu PASS. Playwright demo-usability: 2/2 PASS (đăng nhập Admin, cookie riêng, kiểm chứng DRM, mở khóa và phát phim). Ảnh đã xem: docs/evidence/admin-simplified-dark.png, admin-simplified-light.png, admin-simplified-mobile.png. git diff --check PASS. Không triển khai production; không chạy lại toàn bộ API security suite vì thay đổi chỉ ở giao diện.

## 07/12/2026 — Admin đăng nhập không yêu cầu Google Authenticator

Theo yêu cầu chủ dự án: Admin dùng mật khẩu, không yêu cầu TOTP kể cả tài khoản đã đăng ký hoặc đang chờ thiết lập. API login/me và kiểm tra quyền dùng cùng chính sách. Không giả mạo mfaVerified; bảng phiên Admin ghi Không yêu cầu. User đã bật MFA vẫn phải xác thực. Không sửa .env, không xóa dữ liệu .runtime hoặc bí mật Authenticator đã lưu. Chính sách nâng vai trò vẫn giữ nguyên.

Kết quả thực chạy local:
- scripts/checks.mjs --build: PASS (typecheck backend/tests/User/Admin, ESLint, 4 Jest, build backend và hai Next apps).
- tests/integration.ts: 40/40 PASS; tests/demo-usability.ts: 6/6 PASS.
- tests/advanced-security.ts: 21/21 PASS khi chạy lại. Lần đầu chạy nối tiếp gặp HTTP 429 đăng ký; không nới rate limit.
- tests/upload-streaming.ts: 7/7 PASS, gồm upload qua proxy và từ chối phiên thu hồi.
- Playwright tests/e2e/demo-usability.spec.ts --reporter=line: 2/2 PASS, đăng nhập Admin không OTP, reload, cookie riêng, kiểm chứng DRM và mở khóa phim.
- ESLint riêng security-center.tsx và git diff --check: PASS.

Chỉ kiểm thử môi trường local; chưa xác minh triển khai production. ClearKey là bảo vệ phục vụ giáo dục.

# Báo cáo kiểm chứng ComNgon

## Banner gần toàn màn hình — 06/12/2026

Banner ảnh/video dùng 92svh (fallback 92vh), tối thiểu 600 px trên desktop và đủ chiều cao nội dung trên mobile. Bỏ giới hạn 1920 px ở vùng banner để phủ hết màn hình rộng; phần danh sách phim vẫn giới hạn chiều rộng để dễ đọc. Ẩn thanh cuộn trắng của dải chọn phim, giữ cuộn ngang và các nút điều hướng. Production build User đạt (exit 0).

Typecheck User và **4/4 Chromium đạt (37,5 giây)**: ba bài cinema-layout và luồng upload→mã hóa→phát hành→banner video thật. Đo các viewport 1366×768, 1850×932, 2560×1440, 390×844 và 360×640: banner phủ hết chiều ngang, cao ít nhất 92% viewport, tiêu đề nằm dưới header, nút xem nằm trong banner, không tràn ngang. [Số đo](evidence/hero-near-fullscreen.json), [desktop](evidence/hero-near-fullscreen-1850.png), [mobile](evidence/hero-near-fullscreen-390.png). Chỉ sửa CSS; không chạy lại toàn bộ API/security ở vòng này. Chưa kiểm tra Safari/iOS.

## Banner video từ upload và lưu dữ liệu — 06/12/2026

Pipeline upload giữ file gốc trong kho riêng và tài sản/tác vụ trong PostgreSQL. Worker tạo clip quảng bá tối đa 8 giây, H.264 không âm thanh, metadata gốc bị loại bỏ; tạo backdrop 1280×720 và poster 480×720. FFprobe kiểm tra thời lượng/luồng thực trước khi ghi đường dẫn và thời lượng vào `VideoAsset` cùng giao dịch hoàn tất mã hóa. Migration `202612060001_home_previews` chỉ thêm cột nullable và ràng buộc thời lượng, không reset dữ liệu. Các video cũ không bị mã hóa lại.

`/home/featured` ưu tiên video upload mới đã READY, kiểm tra và phát hành. Trang chủ tải lại catalog/banner mỗi 30 giây khi tab hiển thị và khi quay lại tab; không nhấp nháy skeleton trong lần cập nhật nền. Video banner có pause/resume, dừng ngoài màn hình/ẩn tab, chỉ tải khi cần và chờ thao tác với reduced motion/save-data. Có ảnh dự phòng khi phát lỗi. Ảnh mặc định được thay bằng ảnh trích; ảnh URL tùy chỉnh vẫn giữ. Admin có hướng dẫn công khai clip xem trước và trạng thái “Banner đã tạo”.

Clip/ảnh quảng bá được phục vụ qua `/catalog-media/:id/:file` với danh sách tên file cố định, kiểm tra READY/verified/published/deleted mỗi yêu cầu, không cache và hỗ trợ byte range. Kiểm tra đường dẫn khớp chính xác `previews/<assetId>/<file>` ngăn thay đường dẫn database để lộ nguồn. Đây là nội dung quảng bá công khai, không phải đường phát phim DRM: phim đầy đủ vẫn dùng quyền xem, phiên, media token và license. DTO công khai không chứa đường dẫn nguồn/kho mã hóa/khóa DRM.

Kết quả thực tế:

- Áp dụng migration trên database hiện tại và database tạm mới đạt; 4 migrations, 32 bảng ứng dụng. Prisma Client đã sinh lại. Windows khóa DLL của tiến trình cũ nên đã dừng API/worker khi không có tác vụ xử lý, sinh client và chạy lại; không dừng/reset PostgreSQL.
- `scripts/checks.mjs --build` đạt: typecheck backend/tests/User/Admin, ESLint toàn dự án, **4/4 Jest**, build backend và cả hai web.
- **40/40 integration/security** đạt, gồm KID/session/media/license, quyền xem, thu hồi, raw-key exclusion và kích hoạt đồng thời; **7/7 streaming upload** đạt, gồm proxy Admin 16 MB, MFA/role/CSRF, giới hạn dung lượng và pipeline thật.
- **8/8 Chromium** trong hai lượt: 1 bài kiểm thử upload→pipeline→publish→banner thật (26,2 giây), sau đó 7 bài hồi quy theme/thông báo/layout/VI–EN (1 phút). Bài mới xác nhận SHA-256 nguồn không đổi, clip 8 giây không audio bằng FFprobe, metadata và file tồn tại sau reconnect, draft/unverified không phát hành, refresh banner, autoplay/pause/offscreen, reduced motion, lỗi mạng giữ ảnh, byte ranges, giả đường dẫn nguồn bị chặn, unverified/failed/unpublished/deleted bị chặn. Dữ liệu thử được gắn demo và ẩn sau kiểm thử.
- Khởi động lại API/worker bằng launcher rồi kiểm tra lại dữ liệu/file của tài sản thử và các cổng 3000/3001/4000/4001 đều đạt. Dịch vụ hiện sẵn sàng để kiểm thử trên web.

Bằng chứng: [luồng upload/banner và kiểm tra sau restart](evidence/home-video-preview.json), [desktop](evidence/home-video-preview-desktop.png), [mobile](evidence/home-video-preview-mobile.png), [upload](evidence/upload-streaming.json), [API/security](evidence/integration.json), [migration](evidence/migration.json). Hướng dẫn tại [START_HERE](../START_HERE.md#thêm-video-của-bạn). Không chạy lại toàn bộ advanced-security/assessment suite ở vòng này; báo cáo full-suite trước đó không được xem là lần chạy mới. Chưa xác minh S3/Redis/Docker, Safari/iOS hoặc tải production. ClearKey vẫn là bảo vệ giáo dục, không phải DRM thương mại.

## Giữ header trong suốt khi cuộn — 06/12/2026

Theo yêu cầu tiếp theo, bỏ nền, viền, bóng khối và backdrop blur của header User khi cuộn, ở cả sáng/tối. Bỏ override nền kính mờ cũ trong theme sáng. Giữ nền riêng của ô tìm kiếm và popup; chữ/logo và icon có bóng nhẹ theo theme. Nội dung phía sau vẫn nhìn xuyên qua, kể cả ảnh và chữ trên thẻ phim. Thiết lập này thay thế hành vi kính mờ của các vòng trước bên dưới. Production build User đạt (exit 0).

Typecheck User đạt; **4/4 test Chromium đạt (1,1 phút)** bao phủ theme, menu/animation, điều hướng và responsive. Kiểm tra riêng 16 trạng thái ở 390/1512 px, hai theme, cuộn 0 → 280 → 800 → 0 xác nhận background alpha 0 và backdrop-filter none, không lỗi JavaScript/tràn ngang: [kết quả](evidence/header-always-transparent.json), [desktop tối](evidence/header-always-transparent-dark-1512.png), [mobile sáng](evidence/header-always-transparent-light-390.png). Chỉ đổi CSS; không chạy lại API/DRM, chưa xác minh Safari/iOS.

## Header trong suốt trên banner — 06/12/2026

Header trang chủ nằm trực tiếp trên ảnh banner, nền và đường viền trong suốt khi ở đầu trang. Kéo ảnh lên sau header nhưng giữ nội dung hero bên dưới vùng điều khiển, ở desktop lẫn điện thoại. Logo/menu/icon dùng màu sáng, ô tìm kiếm nền trong suốt có viền; gradient tối trên đỉnh ảnh hỗ trợ độ tương phản ở cả hai theme. Khi cuộn quá 24 px, giữ nền kính mờ theo theme; các trang không có banner giữ nền đọc được.

Typecheck User, ESLint component menu và production build User đạt (exit 0). **6/6 test Chromium đạt (1,5 phút)** gồm cinema-layout và appearance-notifications. Kiểm thử hồi quy phát hiện browser khôi phục focus của liên kết vừa bấm sau Back; chỉ dùng focus-visible để xem trước vạch cam, tránh focus chuột lấn trạng thái trang hiện tại. Vòng chạy lại đạt toàn bộ. Đã sửa nền input sáng còn trắng bên trong thanh trong suốt.

Kiểm tra trực tiếp trạng thái đầu trang → cuộn 280 px → đầu trang ở 390/1512 px, sáng/tối, không lỗi JavaScript hoặc tràn ngang: [kết quả](evidence/header-transparency.json), [desktop](evidence/header-transparent-light-1512-0.png), [mobile](evidence/header-transparent-light-390-0.png), [khi cuộn](evidence/header-transparent-light-390-280.png). Script kiểm tra chờ CSS chuyển cảnh hoàn tất thay vì lấy mẫu theo thời gian cố định. Không chạy lại toàn bộ API/DRM; chưa kiểm tra Safari/iOS.

## Thanh đầu trang tự căn và animation — 06/12/2026

Header User dùng grid co giãn để cân khoảng cách logo/menu/tìm kiếm/cụm điều khiển; ô tìm kiếm tối đa 420 px, các nút điều khiển desktop cùng khung 40 px. Giữ bố cục hai hàng trên điện thoại. Menu có vạch cam trượt theo hover/focus và mục đang chọn, tự đo lại khi đổi ngôn ngữ, font hoặc kích thước. Có aria-current, focus bàn phím và tắt chuyển động theo prefers-reduced-motion. Không thêm thư viện animation.

Typecheck User/tests, ESLint phần thay đổi và production build User đạt (exit 0). **7/7 test Chromium đạt (55,9 giây)**: cinema-layout (3), appearance-notifications (3), language (1). Kiểm thử mới phát hiện focus cũ làm vạch cam không trở lại đúng mục khi Back; đã xóa trạng thái xem trước khi URL thay đổi và chạy lại toàn bộ 7 test đạt. Bao phủ hover/rời chuột, Tab/Enter, Back, loại phim, VI/EN, thu nhỏ rồi mở rộng, reduced motion, sáng/tối và bảng thông báo.

Đo trực tiếp 10 chiều rộng 360–2560 px ở cả VI/EN: không tràn ngang hoặc có điều khiển vượt mép phải; [số đo](evidence/header-alignment.json). Đã xem [desktop](evidence/header-balanced-desktop.png) và [mobile](evidence/header-balanced-mobile.png). Giữ nguyên báo cáo full-suite cũ; không chạy lại API/DRM vì thay đổi nằm ở giao diện User. Chưa kiểm thử Safari/iOS.

## Chế độ sáng/tối — 06/12/2026

Thêm nút mặt trời/mặt trăng ở User, Admin và trang đăng nhập. Lựa chọn lưu trong trình duyệt, được áp dụng trước khi hiển thị trang và đồng bộ giữa các tab cùng origin. User (3000) và Admin (3001) lưu lựa chọn riêng. Điều chỉnh nền, chữ, form, bảng, trạng thái DRM và header khi cuộn cho giao diện sáng; giữ lớp phủ phù hợp trên ảnh phim. Kiểm tra các kích thước 360/390/768 px không tràn ngang.

## Bảng thông báo dưới chuông — 06/12/2026

Chuông của User mở bảng ngay trên trang với Tất cả/Chưa đọc, dấu chưa đọc, thời gian, xem thêm và đánh dấu tất cả đã đọc. Dữ liệu lấy từ API của tài khoản đăng nhập; mở bảng không tự đánh dấu đã đọc. Đóng bằng nút X, Escape hoặc bấm ra ngoài. Có trạng thái tải, lỗi, rỗng và lời nhắc đăng nhập cho khách. API hiện trả tối đa 100 thông báo; nút xem thêm mở dần dữ liệu đã tải. Không thay đổi chuông xử lý yêu cầu của Admin.

Typecheck User/Admin/tests, ESLint phần thay đổi và production build cả hai web đạt. **6/6 test Chromium đạt (40,8 giây)**: ba test appearance-notifications, hai cinema-layout và một language. Bao phủ lưu theme sau reload/chuyển trang, đồng bộ tab, responsive, khách mở chuông không đổi URL, lọc thông báo thật của tài khoản kiểm thử riêng, xác nhận trạng thái đã đọc trong database, lỗi API và khôi phục khi mở lại. Lần chạy đầu có một lỗi thao tác test bấm vào tiêu đề bị bảng che; đã đổi điểm bấm ra ngoài và chạy lại đạt. Dữ liệu thông báo thử chỉ thuộc tài khoản kiểm thử.

Đã xem ảnh [User sáng](evidence/theme-light-user.png), [Admin DRM sáng](evidence/theme-light-drm.png), [thông báo tối](evidence/notifications-dark.png) và [thông báo sáng trên điện thoại](evidence/notifications-light-mobile.png). Dùng reporter line để giữ nguyên báo cáo full-suite trước đó. Không chạy lại toàn bộ API/DRM ở vòng giao diện này; chưa xác minh Safari/iOS hoặc triển khai production. Dịch vụ đang chạy của người dùng được giữ nguyên; file tạm và runtime tiếp tục nằm trong project.

## Tinh chỉnh banner và thanh menu — 06/12/2026

Bỏ dòng “Bộ sưu tập minh họa · Video mẫu 12 giây” dưới nút banner và CSS/bản dịch không còn dùng; nhãn demo của nội dung vẫn có ở metadata. Thanh menu chuyển sang nền trong suốt 68%, làm mờ nền phía sau 20 px khi cuộn quá 24 px và trở lại nền ban đầu ở đầu trang. Chữ/nút không giảm opacity; có nền dự phòng nếu trình duyệt không hỗ trợ backdrop-filter và tắt chuyển động khi người dùng chọn reduced motion.

Typecheck User, lint các component thay đổi, production build User và **2/2 test cinema-layout** đạt. Kiểm tra Chromium trực tiếp ở 1512/390 px xác nhận dòng chú thích đã bỏ, trạng thái cuộn xuống/lên, menu mobile, không tràn ngang và không có lỗi JavaScript: [kết quả](evidence/header-scroll.json), [desktop](evidence/header-scroll-desktop.png), [mobile](evidence/header-scroll-mobile.png). Không chạy lại API/DRM trong lần chỉ sửa giao diện này; kết quả vòng tổng bên dưới được giữ nguyên. Chưa xác minh hiệu ứng trên Safari/iOS.

## Rà soát toàn dự án — 06/12/2026

### Các lỗi đã sửa

- QR ảnh: tái hiện lỗi bộ giải mã cũ từ chối QR rõ nét ở mask 0. Phần đọc ảnh chuyển sang jsQR, xử lý pixel ngay trong trình duyệt, giới hạn canvas và giải phóng bitmap; camera vẫn dùng bộ đọc hiện có. Kiểm thử hồi quy bao phủ tám mask, ảnh hỏng, QR Authenticator, liên kết ngoài, xác nhận trước kích hoạt, đúng phim và chống dùng lại. Đóng modal trong lúc chờ quyền camera không còn tạo khung quét dưới kích thước tối thiểu.
- Admin mobile: sửa tràn ngang do nội dung nhật ký dài; diễn giải hoạt động DRM bằng tiếng Việt. Menu có nút đóng và hỗ trợ Escape. Bổ sung kiểm tra chuyển trang khi phản hồi của trang trước đến muộn.
- Player: lấy nhãn demo từ dữ liệu máy chủ, không gắn “clip demo 12 giây” lên video người dùng tải lên; xóa trạng thái cũ khi đổi tập và xử lý việc hủy/đóng player.
- Media token: từ chối token có phần dư hoặc mã hóa không đúng định dạng. Rate limit local lấy địa chỉ kết nối trực tiếp, không cho header forwarded tự chọn nhóm giới hạn.
- Kiểm chứng DRM CLI dùng cùng phép thử FFmpeg thật với Admin: không khóa/sai khóa bị từ chối, đúng khóa giải mã được một khung hình của segment được chọn. Không suy đoán phiên bản công cụ hoặc đưa khóa vào báo cáo.
- Kiểm thử dùng tài khoản riêng, không thay mật khẩu/MFA của chủ máy; các test thay đổi chính sách khôi phục giá trị ban đầu. Typecheck bao gồm cả mã kiểm thử trình duyệt.

### Kiểm tra mã nguồn và thư viện

Typecheck backend, toàn bộ tests, User và Admin; ESLint; **4/4 Jest**; production build backend và cả hai Next.js đều đạt trên Windows ngày 06/12/2026 (`scripts/checks.mjs --build`, exit 0).

`npm audit` toàn bộ cây thư viện giảm từ **19 mục bị ảnh hưởng (18 moderate, 1 critical) xuống 0**. Đã cài lại bằng `npm ci`, sinh lại Prisma Client và kiểm tra phiên bản thực trong `node_modules` khớp lockfile, không chỉ dựa vào metadata của npm. Xem [trước sửa](evidence/dependency-audit-before.json), [audit mới](evidence/dependency-audit.json), [phiên bản đã cài](evidence/installed-dependencies.json). Kết quả audit áp dụng dữ liệu advisory tại thời điểm chạy, không thay thế kiểm toán bảo mật triển khai.

### Kiểm thử tích hợp và trình duyệt

Vòng tổng cuối **PASS**, kết thúc lúc **10:43 ngày 06/12/2026 (Asia/Saigon)**: migration trên database tạm mới có 32 bảng ứng dụng; **80/80** kiểm tra API/bảo mật (40 integration, 21 advanced, 6 assessment, 6 usability, 7 upload); đối chứng DRM thật đạt 3/3; **22/22** test Chromium đạt, không skip và không retry, khoảng 4,5 phút cho browser. Xem [full-suite.json](evidence/full-suite.json), [playwright.json](evidence/playwright.json) và [đối chứng FFmpeg](evidence/drm-proof.json).

Các vòng trước phát hiện lỗi tràn ngang Admin, QR ảnh, camera đóng muộn và một test hết thời gian chờ trang chủ khi `/auth/me` chưa trả về trong 5 giây lúc khởi động lạnh. Đã sửa các lỗi ứng dụng, bổ sung hồi quy và đặt thời gian chờ assertion 15 giây; typecheck lại tests đạt. Vòng tổng cuối chạy lại toàn bộ và đạt, không tính kết quả thất bại cũ thành thành công. Ảnh mới: [Admin mobile](evidence/admin-mobile.png), [User desktop](evidence/user-desktop.png), [User mobile](evidence/user-mobile.png), [DRM](evidence/drm-center-desktop.png).

### Dọn thư mục và giới hạn xác minh

Đã bỏ ba script một lần không còn dùng (`localize-ui`, `reencrypt-demo`, `db-constraints`) và bỏ lệnh trùng migration trong Docker Compose. Script `clean-local.ps1` dọn theo danh sách cố định, kiểm tra đường dẫn nằm trong project và từ chối liên kết; chỉ chạy sau khi dừng dịch vụ. Hướng dẫn chạy, kiểm thử và dọn cache nằm trong [START_HERE](../START_HERE.md).

Đã chạy dọn thực tế: **2.990 file, 657,64 MiB** gồm cache, file tạm, công cụ thử cũ, hai đầu ra JavaScript lỗi thời và hai ảnh trùng. Xem [cleanup.json](evidence/cleanup.json). PostgreSQL được dừng sạch bằng `pg_ctl`; không còn dịch vụ nghe ở 3000/3001/4000/4001/54329, không còn PID file của database hoặc bí danh ổ đĩa do lần kiểm thử tạo. Giữ bản build, thư viện đã cài và báo cáo browser gần nhất để có thể chạy lại.

Giữ nguyên tài liệu yêu cầu gốc, `.env`, database, video và MFA đã thiết lập. Test tạo tài khoản/hoạt động thử thật nên số liệu local có thể bao gồm chúng. Chưa xác minh Docker/Redis/S3/Nginx, quét ZAP bên ngoài, Safari/iOS hoặc tải production trong vòng này. Rate limit phía sau proxy production cần cấu hình tin cậy và kiểm thử riêng. ClearKey và watermark hiển thị là bảo vệ giáo dục, không phải DRM thương mại hay bằng chứng pháp chứng.

## Làm rõ DRM & License — 05/12/2026

- Admin `/drm` có quy trình bảo vệ 4 bước, số liệu thật có ghi phạm vi giới hạn, danh sách tài sản có tìm kiếm/lọc, KID thu gọn, trạng thái phát thử tách biệt và nhật ký license diễn giải bằng tiếng Việt. QR, MFA và watermark được phân biệt với mã hóa DRM.
- Kiểm chứng chỉ chọn demo READY có thời lượng trên 0 đến 30 giây. Ba thẻ chưa chạy không có trạng thái thành công. Kết quả thực gắn với video/thời điểm/phạm vi; đổi video xóa kết quả và lỗi cũ. Xuất JSON bằng danh sách trường cho phép, không xuất khóa. API metadata chỉ bổ sung thời lượng và sắp xếp mới nhất, giữ nguyên xác thực Admin và lựa chọn trường an toàn.
- Typecheck backend/User/Admin, ESLint, **3/3 Jest** và build backend/hai web đạt. Sau chỉnh nhãn truy cập và xóa lỗi khi đổi video, đã build lại Admin. **40/40 integration/security đạt**: MFA, quyền xem, KID, media token, thu hồi, mã kích hoạt cạnh tranh và loại bí mật khỏi metadata.
- **3/3 browser đạt** trên Chromium/Windows: kiểm chứng FFmpeg thật 3/3; JSON tải xuống khớp kết quả public; đổi video bỏ kết quả cũ; tìm phim và phát thử qua EME; desktop 1512 px và không tràn ngang ở 390/768 px; lỗi HTTP 500 dạng text không tạo kết quả giả; dữ liệu rỗng khóa nút; endpoint DRM từ chối khách chưa đăng nhập. Hai tình huống lỗi/dữ liệu rỗng dùng phản hồi giả lập chỉ trong test. Lần đầu test không tìm được select theo tên; đã thêm tên truy cập rõ ràng và chạy lại đạt.
- Đã xem ảnh [toàn trang desktop](evidence/drm-center-desktop.png), [mobile](evidence/drm-center-mobile.png), [kiểm chứng](evidence/drm-proof-screen.png). [JSON kiểm chứng thực](evidence/drm-center-proof.json), [kết quả browser mới nhất](evidence/playwright.json) và [40 API checks](evidence/integration.json).
- Phạm vi: sửa giao diện và metadata quản trị; không đổi thuật toán hay chính sách cấp license. Chưa kiểm thử cloud/S3, Safari/iOS, Widevine/FairPlay hoặc tải production ở vòng này. ClearKey vẫn là bảo vệ giáo dục, không chống quay màn hình. Node, PostgreSQL, video và file tạm kiểm thử nằm trong project; dịch vụ kiểm thử đã dừng sau khi hoàn tất.

## Bản thử theo ảnh tham chiếu — 05/12/2026

Đã thu gọn header/hero, thêm biểu tượng SVG cho các thể loại hiện có và chia Phim nổi bật/Phim lẻ thành hai cột trên desktop. Dưới 1100 px, hai cột chuyển về các hàng riêng; trên điện thoại vẫn cuộn ngang từng hàng. Không thêm VIP, độ phân giải, thời lượng hay thể loại giả từ ảnh mẫu. Các nhãn mở khóa/demo vẫn dựa trên dữ liệu ứng dụng.

Typecheck ba project, ESLint, 3/3 Jest và production build backend/hai web đạt; build User chạy lại sau điều chỉnh cỡ chữ nhãn cũng đạt. **6/6 browser đạt**, khoảng 1,9 phút: điều hướng/bộ lọc/Back/reload, responsive 360–1024 px, VI/EN, đăng ký → duyệt → phát ClearKey → thu hồi, layout User/Admin và kích hoạt/replay. [playwright.json](evidence/playwright.json) hiện ghi vòng 6 test này. Đã xem ảnh [desktop](evidence/user-desktop.png) và [mobile](evidence/user-mobile.png); không chạy lại QR suite và 40 API ở vòng chỉ chỉnh bố cục này. Các dịch vụ kiểm thử tiếp tục dùng `.tools`/`.runtime` trong project.

## Cập nhật 05/12/2026 — layout người xem và dữ liệu local

- Trang chủ chuyển sang điều hướng ngang, hero rộng có chọn banner, ô thể loại và các hàng phim cuộn ngang; bỏ cột dashboard tài khoản khỏi trang chủ. Mã/QR, yêu cầu và thư viện vẫn truy cập qua menu tài khoản/trang riêng. Catalog demo được gắn nhãn dựa trên trường `demo`; không thêm lượt xem, xếp hạng hay số liệu giả.
- Bộ lọc thể loại, loại phim và sắp xếp lưu trong URL, kiểm tra điều hướng cùng trang, tải lại và Back. Tiếp tục xem chỉ hiện với lịch sử thực chưa xem xong. CSS mới chỉ được import ở ứng dụng User.
- **10/10 browser PASS**, khoảng 1,9 phút: hai luồng layout mới; VI/EN; đăng ký → yêu cầu → duyệt → phát ClearKey → thu hồi; desktop/mobile User/Admin; kích hoạt/replay; bốn luồng QR/camera. Kiểm tra không tràn ngang ở 360/390/768/1024 px, ảnh desktop 1512 px. Bằng chứng: [playwright.json](evidence/playwright.json), [desktop](evidence/user-desktop.png), [mobile](evidence/user-mobile.png).
- **40/40 API integration/security PASS** trên database đặt trong project, gồm media/license, quyền xem và concurrent redemption: [integration.json](evidence/integration.json). Typecheck backend/User/Admin, ESLint, 3/3 Jest và build backend/hai Next.js đều đạt. Sau điều chỉnh nhóm tiến trình launcher Windows, chạy lại ESLint các script và kiểm thử khởi động/dừng thực tế đạt.
- Database được dừng trước khi sao chép từ AppData vào `.runtime/postgres`; SHA-256 dữ liệu từng bảng của cả **33 bảng** khớp trước/sau (gồm bảng migration). Bản cũ được giữ nguyên, launcher không sử dụng nó. Node local ở `.tools/node/node.exe`, video ở `.runtime/storage`, temporary/cache của launcher ở `.runtime`. [Bằng chứng chuyển dữ liệu](evidence/local-database.json).
- Đã khởi động lại bằng Node local: User/Admin/API/worker trả HTTP 200. Thử `Ctrl+C` phát hiện các child process cùng nhận tín hiệu trước khi database kết thúc; đã tách nhóm tiến trình Windows. Vòng thử cuối `pg_ctl` báo `server stopped`, không còn listener 3000/3001/4000/4001/54329, không còn `postmaster.pid` hoặc SUBST alias sau dừng. Đã dừng server kiểm thử; dùng `START_COMNGON.cmd` để chạy lại.
- Giới hạn: Chromium headless trên Windows, chưa xác minh Safari/iOS hay triển khai cloud. Không chạy lại toàn bộ Security Center/upload suite ở vòng layout này. Log local vẫn có cảnh báo cấu hình `X-Forwarded-For`/`trust proxy` của rate limiter; cần xác định proxy tin cậy trước khi triển khai nhiều người dùng, không suy diễn các kết quả local thành kiểm toán production. ClearKey vẫn là cơ chế phục vụ nghiên cứu.

Các mục dưới đây lưu kết quả các vòng trước; JSON/ảnh có thể được cập nhật bởi lần chạy mới nhất.

**Cập nhật 28/11/2026:** [sửa đăng nhập, QR trên màn hình và kiểm chứng DRM](security/USABILITY_VERIFICATION.md), tổng 73 kiểm tra API và 10 luồng browser đạt. Các bảng baseline bên dưới giữ lịch sử; xem báo cáo mới cho trạng thái hiện tại.

**Cập nhật Advanced Security:** xem [báo cáo mở rộng](security/VERIFICATION.md). Schema hiện có 32 bảng; browser suite đã bổ sung Security Center, fingerprint và stored-XSS. Các mục bên dưới mô tả baseline ban đầu; JSON evidence được cập nhật bởi lần chạy mới nhất.

Ngày thực hiện: **27/11/2026 (Asia/Ho_Chi_Minh)**. Đây là kết quả chạy trên máy Windows hiện tại, không phải tuyên bố đã kiểm toán production.

## Môi trường đã chạy

Node.js 24.22.3, PostgreSQL 17.7, Prisma 6.19.3, FFmpeg 9.0.2, Shaka Packager 3.9.3. Hai ứng dụng Next.js, NestJS API và worker chạy thành process riêng. Storage riêng trên filesystem; queue job trong PostgreSQL. Chromium chạy headless với EME/ClearKey thực tế.

## Kết quả

| Kiểm tra                               | Kết quả                               | Bằng chứng / cách chạy lại                                                      |
| -------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------- |
| TypeScript backend, User, Admin        | PASS                                  | `node scripts/checks.mjs`                                                       |
| ESLint                                 | PASS                                  | Cùng lệnh trên                                                                  |
| Jest kiểm tra module crypto thực       | **3/3 PASS**                          | AES-GCM/tamper, HMAC/session/TTL, entitlement                                   |
| Production build backend + hai Next.js | PASS                                  | `node scripts/checks.mjs --build`                                               |
| Migration trên database mới            | PASS, **22 bảng**                     | [migration.json](evidence/migration.json); `node scripts/check-migration.mjs`   |
| API integration/security               | **40/40 PASS**                        | [integration.json](evidence/integration.json)                                   |
| Browser E2E                            | **5/5 PASS**                          | [playwright.json](evidence/playwright.json); khoảng 1 phút 20 giây              |
| Ciphertext không có key                | Decode bị từ chối                     | [drm-proof.json](evidence/drm-proof.json)                                       |
| Ciphertext sai key / đúng key          | Bị từ chối / decode thành công        | Cùng bằng chứng DRM                                                             |
| Dependency audit production            | **0 cảnh báo** tại thời điểm kiểm tra | [dependency-audit.json](evidence/dependency-audit.json); `npm audit --omit=dev` |
| Desktop/mobile                         | PASS ở 1512px và 390px                | Ảnh bên dưới; kiểm tra không tràn ngang                                         |

Dependency audit không thay thế penetration test; kết quả chỉ áp dụng lockfile và cơ sở dữ liệu advisories tại thời điểm chạy.

## Những hành vi quan trọng đã được chứng minh

- Đăng ký không thể tự chọn ADMIN; User không gọi được Admin API/upload. Mật khẩu Admin chưa đủ nếu chưa hoàn thành MFA.
- Không có entitlement thì không tạo được phiên phát. Duyệt một series cấp quyền cả tập 1 và tập 2; từng asset vẫn có KID riêng.
- Phiên của người khác, KID của video khác, danh sách trộn KID hợp lệ/sai đều bị từ chối.
- Cả manifest và segment cần cookie đúng chủ phiên, token hợp lệ và quyền hiện tại. Token hết hạn bị từ chối; hỗ trợ HTTP Range.
- Thu hồi/hết hạn chặn playback mới, license, media và heartbeat. Phiên không heartbeat hơn 90 giây không thể tiếp tục; giới hạn hai phiên đồng thời được kiểm tra.
- Origin lạ và CSRF token sai bị từ chối. Block tài khoản và logout làm mất hiệu lực session.
- Redeem đồng thời mã một lượt chỉ có một người thành công; dùng lại cùng user, mã hết hạn, sai recipient và mã vô hiệu hóa bị từ chối.
- Dashboard phân nhóm người dùng không đếm trùng entitlement; thứ tự xem nhiều sử dụng số phiên thật, có kiểm tra pagination.
- Không có endpoint public cho video gốc; Admin metadata không trả password hash/TOTP secret/raw key/encrypted key.

## Năm luồng trình duyệt

1. Đổi Việt/Anh tại đăng nhập User, catalog/khám phá và đăng nhập Admin.
2. Đăng ký → gửi yêu cầu → Admin duyệt bằng UI → Shaka phát video CENC thật (thời gian video tăng) → watermark → thu hồi → player báo mất quyền.
3. Catalog, đăng nhập và Admin ở desktop/mobile; kiểm tra menu, tìm kiếm, không tràn ngang; chụp ảnh.
4. Trang kích hoạt nhận mã từ URL fragment, cấp quyền qua UI và từ chối replay.
5. Admin tạo phim/tập → upload MP4 qua UI → worker transcode/mã hóa → Shaka preview → xác nhận → publish. Phim thử được xóa mềm sau test.

## Kiểm tra DRM

Clip mẫu tự tạo dài 12 giây; không sử dụng phim thương mại. Pipeline tạo 480p/720p, AAC và MPEG-DASH CENC. `--clear_lead 0` loại bỏ đoạn rõ đầu video. Worker chỉ đánh dấu READY sau kiểm tra MPD và decode âm tính/dương tính; bước VERIFIED vẫn cần Admin preview. Proof độc lập kiểm tra cả trường hợp khóa sai.

## Ảnh giao diện

- [User desktop](evidence/user-desktop.png), [User mobile](evidence/user-mobile.png).
- [Đăng nhập desktop](evidence/login-desktop.png), [đăng nhập mobile](evidence/login-mobile.png).
- [Admin desktop](evidence/admin-desktop.png), [Admin mobile](evidence/admin-mobile.png).
- [Player đang phát](evidence/player-desktop.png).

## Chưa kiểm chứng / giới hạn triển khai

- Docker Compose, Redis/BullMQ, MinIO và Nginx đã có cấu hình/adapter nhưng **chưa chạy** vì máy hiện tại không có Docker.
- Chưa chạy ZAP, pentest độc lập, benchmark tải cao, backup/restore production hoặc TLS trên domain thật.
- SMTP có adapter; chưa gửi mail tới nhà cung cấp bên ngoài. Local reset dùng file riêng `.runtime/mail`.
- Camera QR vật lý, Firefox, Safari, thiết bị iOS/Android chưa được chạy thử. Luồng nhập mã và QR token đã kiểm thử.
- UI demo tải tối đa 100 phim; các danh sách Admin giới hạn 200 bản ghi, logs 100–200. Cần server pagination toàn bộ Admin và streaming upload/storage khi mở rộng.
- Nội dung phim giữ ngôn ngữ nguồn; một số thông báo validation trả từ API vẫn là tiếng Việt khi UI chọn English.
- ClearKey không bảo vệ tuyệt đối trước trích xuất key/ghi màn hình. Watermark overlay chỉ hỗ trợ đối chiếu. Xem [SECURITY.md](../SECURITY.md).

## Chạy lại

Giữ `node scripts/dev.mjs` chạy và chuẩn bị demo theo README, sau đó:

```powershell
node scripts/checks.mjs --build
node node_modules/tsx/dist/cli.mjs tests/integration.ts
node node_modules/playwright/cli.js test
node node_modules/tsx/dist/cli.mjs scripts/drm-proof.ts
```

Test ghi tài khoản `@example.test`, request, phiên và audit thật vào database. Không chạy integration trên dữ liệu production. Token/credential dùng trong test chỉ lưu dưới `.runtime`, bị Git ignore. Báo cáo HTML/trace tại `playwright-report` và `test-results` cũng bị ignore.
