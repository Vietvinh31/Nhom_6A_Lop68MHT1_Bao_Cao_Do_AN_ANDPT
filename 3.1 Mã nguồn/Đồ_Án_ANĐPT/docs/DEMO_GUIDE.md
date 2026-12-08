# Kịch bản bảo vệ đồ án ComNgon (10–15 phút)

## Chuẩn bị

Chạy `node scripts/dev.mjs`. Mở `.runtime/DEMO_ACCESS.md` để xem tài khoản. Admin đăng nhập bằng mật khẩu; User đã bật MFA vẫn phải nhập mã Authenticator. Hai cổng dùng cookie riêng và có thể mở cùng trình duyệt.

Chín bộ phim minh họa, mười một tập, mỗi tập dùng clip tự tạo 12 giây; hai series có hai tập. Không chứa phim thương mại. Ba phim lẻ mới: Chuyến tàu cuối, Hẹn ngày nắng, Bí mật dưới biển. Tài khoản demo User không được seed quyền xem; phải xin quyền hoặc kích hoạt.

## 1. Giới thiệu (1 phút)

Trình bày đề tài chính DRM; bổ trợ RBAC/MFA, kiểm thử kiểm soát truy cập và watermark hỗ trợ truy vết. Nêu rõ ClearKey là mô phỏng học tập.

## 2. Quản trị nội dung (3 phút)

1. Đăng nhập Admin bằng tài khoản và mật khẩu ở http://localhost:3001.
2. Quản lý phim → Thêm phim. Điền tên, mô tả, chọn Có DRM; ảnh lấy tự động hoặc kéo ảnh từ máy vào form.
3. Các tập & upload → thêm tập → chọn `.runtime/demo/comngon-12s.mp4`.
4. Xử lý video → quan sát tiến độ từ database, 480p/720p, chuyển mã/mã hóa/đóng gói.
5. Preview DRM → play. Xác nhận đạt kiểm tra.
6. Quay lại Quản lý phim → Phát hành.

## 3. Quyền xem theo bộ phim (3 phút)

1. User đăng ký hoặc đăng nhập ở http://localhost:3000.
2. Mở chi tiết “Hành trình bình minh”. Khi chưa có quyền, không thể chọn tập để phát.
3. Gửi yêu cầu. Gửi trùng bị chặn; trạng thái là Chờ duyệt.
4. Admin mở Yêu cầu mở khóa, chọn thời hạn 7 ngày, Duyệt và Xác nhận.
5. User tải lại trang: trạng thái Đã mở khóa, các tập đều xem được.
6. Mở tập 1 và play; giải thích Shaka/EME/CENC. Mở tập 2, không phải xin quyền lại.

## 4. Mã kích hoạt / QR (2 phút)

1. Admin tạo mã một lần, hạn mã 24 giờ, quyền xem 7 ngày cho một phim khác.
2. Mã và QR hiện một lần. QR chứa URL + token, không có key DRM.
3. User mở Nhập mã, dán mã hoặc quét bằng camera và xác nhận.
4. Nhập lại mã: bị từ chối. Mã dùng nhiều lượt vẫn chỉ cho mỗi user redeem một lần.

## 5. Thu hồi và truy vết (2 phút)

1. Ghi nhận watermark CN-… trên video, chờ khoảng 15 giây để thấy thay vị trí.
2. Admin → Nhật ký bảo mật → nhập watermark để đối chiếu user/session/episode.
3. Admin → Quyền xem → Thu hồi → xác nhận.
4. User không mở phiên mới; heartbeat nhận từ chối và player dừng/unload. Key/buffer đã nhận không thể thu hồi về mặt mật mã.

## 6. Bằng chứng kiểm thử (2 phút)

- Mở `docs/evidence/integration.json`: các ca quyền, KID sai, CSRF, race, replay, hết hạn.
- Admin → DRM & License → chọn video → Chạy kiểm chứng: xem kết quả không khóa / khóa sai / khóa đúng ngay trên trang. Chi tiết: [DRM_DEMO](security/DRM_DEMO.md).
- Chạy `npm test` và `npm run test:integration` nếu cần biểu diễn trực tiếp.
- Mở Swagger tại http://localhost:4000/api/docs.

## Câu hỏi thường gặp

**Admin duyệt có giải mã file trên server không?** Không. Entitlement chỉ quyết định có cấp license hay không. File vẫn mã hóa trong kho riêng.

**QR có phải mã hóa video không?** Không. QR là cách vận chuyển token kích hoạt quyền.

**Tại sao không chỉ bảo vệ manifest?** Segment URL có thể được lấy lại trực tiếp; gateway phải kiểm tra tất cả tài nguyên.

**Tại sao mã một lần không bị dùng đồng thời?** Transaction Serializable kết hợp conditional update và unique redemption; test gửi hai yêu cầu song song chỉ một request thắng.

**Tại sao ClearKey vẫn có thể bị lấy key?** Key system này phục vụ nghiên cứu, trả key cho CDM/browser do người xem kiểm soát; không cung cấp security level phần cứng.

**Watermark chứng minh người dùng phát tán không?** Không. Chỉ cung cấp đầu mối đối chiếu, cần chứng cứ bổ sung.

**Các số trên dashboard là gì?** Số thật từ database, gồm tài khoản/phiên phát sinh trong quá trình kiểm thử. Không mô phỏng hàng nghìn lượt xem.
