# Đăng nhập, Authenticator và kiểm chứng DRM

## 1. Tài khoản trên máy demo

Chạy `START_COMNGON.cmd`. Người xem: http://localhost:3000, `user1 / 123456`. Admin: http://localhost:3001, `admin / 123456`. Hai cổng có cookie phiên riêng, không cần cửa sổ ẩn danh.

Admin đăng nhập bằng tài khoản và mật khẩu, không bắt buộc Authenticator theo lựa chọn của chủ dự án. User đã bật xác thực hai bước vẫn phải nhập mã TOTP. Thiết lập tại Tài khoản → Xác thực hai bước. Nếu mã đã dùng, chờ chu kỳ kế tiếp; kiểm tra giờ tự động trên điện thoại nếu bị từ chối.

QR Authenticator chứa thông tin đăng ký TOTP, khác với QR mã kích hoạt phim. Điện thoại không cần truy cập localhost để quét QR Authenticator. Đừng chia sẻ ảnh QR cá nhân.

**User cũng dùng được Authenticator:** Tài khoản → Xác thực hai bước → nhập mật khẩu hiện tại → Hiện QR Authenticator → quét bằng điện thoại → nhập mã 6 số và xác nhận. Bật MFA không cấp quyền xem và không phải thanh toán. Lần sau đăng nhập sẽ yêu cầu mã từ ứng dụng.

## 2. Xem bằng chứng mã hóa ngay trên giao diện

### Đọc trang DRM & License mới

Mở **Admin → DRM & License** (`http://localhost:3001/drm`). Giao diện chính gồm ba phần:

1. **Video đã chọn** — Chọn tập phim, mở **Xem cách đóng gói và thông tin kỹ thuật** để xem ContentProtection, KID, dung lượng và SHA-256 của các file mẫu.
2. **Kiểm chứng mã hóa DRM** — Chọn video DRM đã xử lý xong, bấm **Chạy kiểm chứng**. Ba thẻ chỉ hiện kết quả sau khi máy chủ thực thi; khung hình được giải mã thật từ phân đoạn đầu. Có thể tải JSON không chứa khóa. Không giới hạn video nguồn ở 30 giây; giới hạn 30 giây áp dụng cho mỗi lệnh FFmpeg của phép kiểm chứng.
3. **Thử quyền xem** — Tạo USER thử nghiệm, thử chưa có quyền, cấp quyền, từ chối/cho phép license và thu hồi. Mở **Xem nhật ký và tải bằng chứng** để xem Shaka, hệ thống khóa thực tế và phản hồi HTTP. Làm theo [kịch bản từng bước](../DRM_WORKFLOW.md).

Mở **Tra cứu nâng cao** để xem kho DRM, thống kê và nhật ký cấp phép. Các ô thống kê dùng dữ liệu thực đang tải: tối đa 200 tài sản gốc có khóa và 100 yêu cầu license mới nhất, không phải tổng toàn hệ thống. Bản fingerprint theo người nhận được quản lý tại Security Center. Dữ liệu local có thể gồm tài khoản và hoạt động kiểm thử.

### DRM đã được áp dụng ở đâu?

| Lớp                                              | Mã thực hiện                                                                      | Chỗ quan sát trên giao diện                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Chuyển mã và mã hóa AES-128 CENC trước phát hành | `apps/video-worker/src/pipeline.ts`: FFmpeg → Shaka Packager → MPD/segment mã hóa | Admin → Xử lý video, Preview DRM                                                               |
| Bảo vệ khóa lưu trữ bằng AES-256-GCM             | `packages/config/security.ts`: seal/unseal; bảng DrmKey lưu encryptedKey          | Admin → DRM & License chỉ hiển thị KID và phiên bản                                            |
| Quyền truy cập manifest/segment                  | `apps/api/src/playback.controller.ts`: GET media/:session/:file                   | User không có quyền bị chặn ngay từ tạo phiên; kiểm thử media từ chối phiên/token không hợp lệ |
| Cấp license đúng người, phiên, tập, KID          | `apps/api/src/playback.controller.ts`: POST drm/clearkey/license                  | Admin → DRM & License → Yêu cầu cấp license gần đây                                            |
| Giải mã và phát trên trình duyệt                 | `packages/ui/player.tsx`: Shaka Player, EME, org.w3.clearkey                      | User → phim đã có quyền → Xem ngay                                                             |
| Bằng chứng giải mã đối chứng                     | `apps/api/src/drm-proof.ts`                                                       | Admin → DRM & License → Chạy kiểm chứng                                                        |

Luồng: **upload → chuyển mã → mã hóa → kho riêng → kiểm tra quyền → tải media mã hóa + license được cấp phép → player giải mã**. Khi tạo bản fingerprint demo riêng cho người nhận, worker nhúng dấu trước rồi mã hóa bản đó; media và license phải khớp KID của bản riêng.

QR, MFA, entitlement và watermark là lớp bổ trợ. QR chuyển mã kích hoạt; MFA xác thực tài khoản; entitlement cấp quyền theo phim; watermark/fingerprint hỗ trợ đối chiếu phiên hoặc bản sao. Không gọi riêng các thành phần này là DRM.

### Các bước biểu diễn

1. Admin → **DRM & License** → **Kiểm chứng mã hóa DRM**.
2. Chọn một video demo, bấm **Chạy kiểm chứng**.
3. Máy chủ lấy init + segment 480p thật trong kho riêng, chạy FFmpeg ba lần với cùng dữ liệu: không khóa, khóa ngẫu nhiên sai, khóa đúng.
4. Kết quả đạt: không khóa và khóa sai không giải mã được; khóa đúng giải mã được một khung hình. Hiện **Đạt 3/3 phép thử**, thuật toán AES-128 CENC và thời gian thực thi. Lỗi công cụ hoặc thiếu file được báo lỗi, không được tính thành bằng chứng đạt.
5. Kết quả được lưu trong Nhật ký bảo mật với sự kiện `DRM_PROOF`. UI và bản ghi không chứa khóa DRM thô. Nút này dành cho Admin có phiên hợp lệ và video DRM đã xử lý xong. Chỉ kiểm tra một khung hình từ phân đoạn đầu; mỗi lệnh FFmpeg tối đa 30 giây, một phép thử đồng thời trên mỗi API process, tối đa 6 yêu cầu/phút.

Đây là bằng chứng segment được mã hóa. Kiểm soát quyền xem là lớp riêng: API kiểm tra tài khoản, quyền, phiên, tập và KID. ClearKey và watermark hiển thị phục vụ học tập, không phải DRM thương mại hoặc bằng chứng pháp y; không ngăn được quay màn hình.

## 3. Demo phim khóa → mở khóa → phát

Ba phim mới **Chuyến tàu cuối**, **Hẹn ngày nắng**, **Bí mật dưới biển** đều là phim lẻ một clip tự tạo 12 giây, được mã hóa riêng. User demo chưa được cấp quyền cho các phim này.

1. User mở phim: thấy **Phim đang khóa**, ô nhập mã ngay tại trang; nút phát bị khóa.
2. Admin → **Mã kích hoạt** → tạo mã cho đúng phim; có thể giới hạn một lượt và thời hạn.
3. Sao chép mã vào ô trong trang phim của User → **Kích hoạt ngay**. Mã phim khác bị từ chối và không mất lượt.
4. Sau khi hợp lệ, bảng khóa biến mất, nút **Xem ngay** hoạt động. Hoặc User gửi yêu cầu, Admin duyệt rồi User tải lại trang.
5. Thu hồi quyền trong Admin để kiểm chứng việc chặn phiên phát, media và license.

Không dùng QR Authenticator để mở khóa phim. Khi nhập mã, hệ thống cấp quyền truy cập; file trong kho vẫn giữ nguyên dạng mã hóa.

**Mở bằng QR Admin cấp:** trong trang phim chọn **Đọc QR mở khóa phim** → **Bật camera đọc QR** hoặc **Đọc ảnh QR** (PNG/JPEG/WebP, tối đa 5 MB). Sau khi đọc, bấm **Điền mã vào biểu mẫu**, kiểm tra đúng phim và xác nhận kích hoạt. Đọc QR chưa tiêu thụ mã; chỉ redeem thành công mới trừ lượt. Đóng hộp thoại sẽ tắt camera. Ảnh QR được giải mã trong trình duyệt, không tải lên server.

QR kích hoạt là một mã cấp quyền do Admin tạo. QR chuyển khoản là nghiệp vụ thanh toán khác, chưa được tích hợp; TOTP không thể chứng minh đã chuyển tiền. QR Authenticator chỉ dùng để thiết lập một lần, không quét lại mỗi lần xem phim.

Thư viện hỗ trợ [camera và ảnh QR](https://scanapp.org/html5-qrcode-docs/docs/apis/classes/Html5Qrcode); [quyền camera của trình duyệt](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) cần ngữ cảnh an toàn. Demo localhost trên máy hiện tại hỗ trợ camera; đường dẫn localhost trong QR kích hoạt không mở được server của máy tính từ điện thoại khác.

## 4. Cấu hình phát triển

Alias `user1` và `admin` chỉ có khi `DEMO_SIMPLE_LOGIN=true` và không chạy production. API từ chối khởi động production nếu còn bật chế độ này. Đăng ký mới vẫn yêu cầu mật khẩu từ 10 ký tự. Trước triển khai phải đổi hai mật khẩu demo và tắt cờ.

`scripts/setup-friendly-demo.ts` là thao tác đặt lại **hai tài khoản seed trên máy**: đổi mật khẩu thành 123456, thu hồi phiên, mở khóa thiết bị và xóa TOTP đang bật. Script giữ secret chờ thiết lập của Admin, nhưng đăng nhập Admin hiện không yêu cầu mã hay tự hiện QR. Không chạy tự động lúc khởi động; chỉ chạy khi chủ máy muốn đặt lại tài khoản demo. Tài khoản khác và quyền xem không bị thay đổi.

Nếu mất điện thoại: chủ máy có thể dùng script này để đặt lại tài khoản demo; đây không phải luồng khôi phục cho người dùng production. Không dùng script với database production.
