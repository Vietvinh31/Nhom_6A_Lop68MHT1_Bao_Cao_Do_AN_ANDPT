# Kiểm chứng đăng nhập, QR và demo DRM — 28/11/2026

Môi trường: Windows cục bộ, PostgreSQL thật, API và worker đang chạy, Chromium headless với EME/ClearKey. Đây là kết quả kiểm thử đồ án, không phải chứng nhận DRM thương mại.

## Cập nhật bộ quét QR và liên kết đề tài

### Sửa upload video lớn — 28/11/2026

Tái hiện thực tế bằng MP4 tự tạo 16.877.224 byte: cùng file và phiên Admin, qua Next trả 500 text `Internal Server Error`, trực tiếp API trả 201 JSON. Lỗi giao diện tiếp theo là `JSON.parse` không có try/catch trong `xhr.onload`, khiến Promise upload không được reject đúng cách và gây runtime overlay. Bằng chứng trước sửa: [upload-before-fix.json](../evidence/upload-before-fix.json).

Đã tách hai upload endpoint (video 500 MB, mẫu điều tra 50 MB) sang Route Handler chuyển tiếp stream và loại khỏi Next Proxy/body clone 10 MB. Handler xác thực Admin/MFA/CSRF trước khi chuyển tiếp; Nest vẫn kiểm tra lại. Multipart được giới hạn có thêm 1 MB overhead, không tăng giới hạn file. Kho local dùng copyFile, kiểm tra chữ ký chỉ đọc đầu file; frontend xử lý cả text/HTML/JSON, timeout/network error, cho phép chọn lại cùng file và hiển thị lỗi ngay trong hộp thoại.

**7/7 kiểm tra upload API đạt:** anonymous/CSRF, USER token giả tên cookie admin, Admin chưa MFA, Content-Length quá lớn, file sai chữ ký, 16 MB đến kho đúng SHA-256 và worker mã hóa READY. Xem [upload-streaming.json](../evidence/upload-streaming.json). **40/40 kiểm tra nền tảng** đã chạy lại đạt. File lớn là clip 12 giây có ISO BMFF free box, kiểm tra dung lượng truyền mà không kéo dài thời gian transcode.

Kiểm thử giao diện fault injection dùng 500 text, 502 HTML, 413 JSON và 200 sai định dạng; xác nhận không có pageerror, nút upload hoạt động trở lại, rồi upload thật chính file 16 MB đó. Lượt đầu phát hiện thông báo toast ngoài modal không được công cụ trợ năng nhìn thấy; đã chuyển lỗi vào `role=alert` ngay trong dialog và chạy lại đạt. [Ảnh lỗi được xử lý trong hộp thoại](../evidence/upload-error-handled.png) là lỗi mô phỏng có kiểm soát, không phải màn hình server đang hỏng.

Vòng xác minh cuối sau sửa upload: **5/5 browser đạt trong khoảng 1,5 phút**, gồm xử lý lỗi/retry file lớn, tạo phim → upload → mã hóa → preview → phát hành và ba luồng Security Center (XSS, các module, fingerprint/điều tra). [playwright.json](../evidence/playwright.json) hiện ghi vòng 5 test này. Đã kiểm tra ảnh lỗi trong dialog; không có runtime overlay. `node scripts/checks.mjs --build` đạt: typecheck backend/User/Admin, ESLint, 3/3 Jest, build backend và production build hai website. Chưa chạy lại toàn bộ browser suite trong vòng upload này.

Đã xác nhận PostgreSQL 17.7 tại 127.0.0.1:54329, database comngon, thư mục dữ liệu `C:/Users/admin/AppData/Local/ComNgon/data17`; kho video local `D:/Đồ_Án_ANĐPT/.runtime/storage`. Hướng dẫn kết nối và thêm video đã cập nhật ở START_HERE. Chưa chạy file đủ 500 MB hoặc tải đồng thời, MinIO/S3 và Nginx/Docker chưa kiểm chứng lại; thay đổi stream S3 và overhead Nginx chỉ được kiểm tra mã/typecheck. Các giới hạn triển khai ngoài local vẫn áp dụng.

### Sửa luồng QR

Đã bổ sung bộ quét camera khởi động theo nút bấm, đọc ảnh QR cục bộ, phân biệt otpauth với mã kích hoạt, chặn URL QR khác origin, giữ movieId khi đọc QR tại phim và xác nhận trước redeem. User thấy trạng thái MFA đã bật sau đăng ký và sau tải lại trang; bật MFA không cấp entitlement. Security Center có phần chỉ rõ vai trò đề tài 8/10/11/12 và liên kết kiểm chứng DRM.

Bốn luồng QR đã chạy bằng Chromium thật: (1) ảnh QR → xác nhận → sai phim không trừ lượt → đúng phim mở khóa → replay bị chặn; (2) phân biệt QR Authenticator/URL ngoài → đăng ký MFA thật → vẫn không tự có quyền phim; (3) từ chối quyền camera → thông báo đúng → đọc ảnh vẫn hoạt động; (4) camera giả khởi động một lần, không báo lỗi khi cập nhật giao diện, tắt khi đóng và khi cấp quyền chậm.

Lần kiểm thử đầu phát hiện stream còn sống nếu quyền camera trả về sau khi React tháo hộp thoại. Đã giữ tham chiếu node sở hữu stream, dừng các track ngay cả khi thư viện chưa báo trạng thái scanning, rồi chạy lại cả bốn luồng đạt. Không dùng camera vật lý của chủ máy trong kiểm thử tự động. [Ảnh giao diện chọn cách đọc QR](../evidence/qr-choices.png).

Đã chạy lại 40 kiểm tra API gồm concurrent redemption, replay, entitlement, media và license, đạt 40/40. Typecheck ba project, ESLint, 3/3 Jest và build backend/hai web đều đạt. Test helper dùng Admin fixture riêng để không đăng ký/reset MFA của tài khoản chủ máy.

Vòng browser sau cùng: **12/12 PASS, khoảng 2 phút 36 giây** (4 luồng QR mới và 8 luồng hồi quy catalog, đăng ký/duyệt/phát/thu hồi, VI/EN, layout, Security Center, fingerprint và upload). Hai luồng demo-usability của vòng trước không nằm trong lần chạy này. Kết quả 40 API và 12 browser đã nhập vào Security Assessment bằng adapter chỉ giữ summary; không đưa ảnh QR MFA, cookie hay response license vào báo cáo. Xem [playwright.json](../evidence/playwright.json) và [reports](../evidence/reports/).

Các kết quả ở bảng bên dưới là vòng kiểm thử đăng nhập/DRM trước thay đổi bộ quét; JSON được cập nhật khi chạy hồi quy mới.

## Kết quả thực tế

| Nhóm                                                       | Kết quả                           | Bằng chứng                                                       |
| ---------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------- |
| Typecheck backend/User/Admin, ESLint                       | PASS                              | `node scripts/checks.mjs --build` chạy lại sau thay đổi cuối     |
| Jest crypto                                                | 3/3 PASS                          | Cùng lệnh trên                                                   |
| Build backend và hai Next app                              | PASS                              | Cùng lệnh trên, cả hai có Proxy phân biệt cổng                   |
| API nền tảng, quyền, media/license, KID, mã dùng đồng thời | 40/40 PASS                        | [integration.json](../evidence/integration.json)                 |
| IAM, MFA, thiết bị, tracing, DCT                           | 21/21 PASS                        | [advanced-security.json](../evidence/advanced-security.json)     |
| Assessment và hardening                                    | 6/6 PASS                          | [assessment-security.json](../evidence/assessment-security.json) |
| Luồng mới: alias, QR, khóa phim, DRM, mã đúng phim         | 6/6 PASS                          | [demo-usability.json](../evidence/demo-usability.json)           |
| Chromium E2E                                               | 10/10 PASS, khoảng 2 phút 24 giây | [playwright.json](../evidence/playwright.json)                   |

Browser đã kiểm tra đăng nhập Admin qua QR/TOTP, tải lại trang vẫn tiếp tục thiết lập, QR không tràn ngang ở màn hình 390px, đăng nhập `user1` và giữ nguyên tài khoản Admin trong cùng browser context, bấm kiểm chứng DRM, nhập mã ngay tại phim khóa và phát video mã hóa sau mở khóa. Tám luồng hồi quy cũ cũng đạt, gồm upload → mã hóa → preview → phát hành, fingerprint và kiểm tra stored XSS.

Phép thử DRM dùng init + segment 480p thật; khóa đúng phải tạo được bản ghi `framemd5` của một khung hình, không chỉ dựa vào exit code. Khóa sai được tạo ngẫu nhiên và kiểm tra khác khóa đúng. Lỗi thiếu công cụ, timeout hoặc không lấy được file không được coi là bằng chứng thành công. Sau khi siết kiểm tra khung hình, nhóm API mới 6/6 đã chạy lại đạt.

## Các lần chạy chưa đạt và cách xử lý

- Lần chạy nhiều nhóm đăng nhập liên tiếp chạm giới hạn 30 request/phút, nhận 429. Đã giữ nguyên giới hạn bảo mật, chờ cửa sổ mới và chạy lại đạt.
- Một assertion browser chờ 5 giây hết hạn khi trang User còn đang xử lý đăng nhập trong lúc máy chạy build và xử lý video. Đã tăng thời gian chờ của assertion đăng nhập lên 20 giây, đợi hàm hoàn tất đăng nhập để lỗi được hiển thị đúng, và chạy lại toàn bộ 10 luồng đạt.

## Giao diện được kiểm tra

- [Đăng nhập desktop](../evidence/login-desktop.png), [điện thoại](../evidence/login-mobile.png).
- [Phim đang khóa và ô nhập mã](../evidence/locked-movie.png).
- [Kết quả DRM trên giao diện](../evidence/drm-proof-screen.png).

Đã bỏ đoạn giới thiệu dài và ba ô tính năng khỏi trang login. Điện thoại ẩn thêm tiêu đề quảng bá để ưu tiên biểu mẫu. Ảnh QR chứa thông tin đăng ký MFA nên không đưa vào bằng chứng công khai.

## Phạm vi chưa xác minh

- Không thao tác trực tiếp trên điện thoại thật/ứng dụng Google Authenticator; đã kiểm tra QR được trả dưới dạng ảnh và TOTP xác nhận bằng secret của tài khoản kiểm thử riêng.
- Không triển khai public, không thử camera quét mã kích hoạt qua mạng ngoài; cấu hình Docker/Redis/MinIO vẫn có các giới hạn triển khai đã ghi trong báo cáo trước.
- ClearKey và watermark hiển thị là bảo vệ giáo dục; không chống quay màn hình và không bảo đảm truy vết pháp y.
- Chỉ kiểm chứng một khung hình của một segment cho mỗi lần bấm; kết quả không đại diện cho mọi segment hoặc mọi tài sản trong kho.

Tài khoản thử nghiệm và log do các bộ kiểm thử tạo ra là dữ liệu local. Ba phim mới là metadata minh họa, dùng clip tự tạo 12 giây và khóa riêng cho mỗi tài sản.
