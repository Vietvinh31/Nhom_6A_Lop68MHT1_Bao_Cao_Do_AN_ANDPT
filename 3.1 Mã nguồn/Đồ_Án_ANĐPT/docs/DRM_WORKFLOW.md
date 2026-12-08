# Trình diễn chu trình DRM trong Admin

Mở `http://localhost:3001/drm` sau khi chạy `START_COMNGON.cmd`. Đăng nhập Admin, chọn tập phim ở đầu trang. Đây là giao diện dành cho đề tài 02: từ đóng gói nội dung đến cấp phép sử dụng.

## Chuẩn bị

- Tạo phim có bật DRM, thêm tập, tải video lên và chờ xử lý xong.
- Phát thử trong quản lý phim, xác nhận và phát hành phim/tập trước khi thử quyền USER.
- Dùng Chrome hoặc Edge trên localhost/HTTPS hỗ trợ EME. FFmpeg và Shaka Packager phải được cài theo README.
- Có thể sử dụng clip demo đã chuẩn bị. Không cần thay video thật để trình diễn.

## Kịch bản trình bày

Giao diện chính gồm 3 phần: **Video đã chọn → Kiểm tra mã hóa → Thử quyền xem**. Các nút cấp/thu hồi và chặn/cho phép license chỉ hiện khi phù hợp với trạng thái đã được máy chủ xác nhận. Ô hướng dẫn phía trên các nút chỉ ra thao tác tiếp theo.

Mở **Xem cách đóng gói và thông tin kỹ thuật** để xem manifest, KID, phân đoạn và SHA-256. Mở **Xem nhật ký và tải bằng chứng** dưới trình phát để xem sự kiện Shaka và tải JSON. Hai mục này mặc định thu gọn để dễ theo dõi.

1. **Đầu vào và đóng gói:** xem thời lượng, dung lượng nguồn; thông tin ContentProtection, KID, Representation đọc từ manifest. Danh sách mẫu manifest/init/segment ghi dung lượng và SHA-256 tính trên dữ liệu lưu trữ thật. Không công khai video nguồn hoặc khóa.
2. **Kiểm chứng mã hóa:** bấm Chạy kiểm chứng. FFmpeg thử cùng phân đoạn 480p đầu tiên không khóa, khóa sai và khóa đúng. Phải đạt cả ba phép thử; khung hình hiển thị được giải mã từ phân đoạn, không phải poster. Có thể tải kết quả JSON không chứa khóa.
3. **Chưa có quyền:** tạo phiên USER thử nghiệm rồi bấm Phát phiên mới. Mong đợi từ chối tạo phiên vì chưa có quyền xem.
4. **Có quyền và license:** bấm Cấp quyền, sau đó Phát phiên mới. Xem phiên bản Shaka, yêu cầu manifest, phản hồi license, key system `org.w3.clearkey`. Nhấn Play và quan sát sự kiện video đang phát.
5. **Có quyền nhưng thiếu license:** bấm Từ chối license, sau đó Phát phiên mới. Máy chủ từ chối license của tài khoản thử nghiệm; player không giải mã được nội dung. Đây là kiểm tra tại máy chủ, không phải chỉ vô hiệu hóa nút Play.
6. **Khôi phục:** bấm Cho phép license và Phát phiên mới để đối chiếu.
7. **Thu hồi:** bấm Thu hồi quyền và Phát phiên mới. Phiên mới bị từ chối; media/license của phiên cũ cũng bị chặn khi yêu cầu tiếp theo đến máy chủ.
8. Tải nhật ký phiên thử rồi bấm Kết thúc. Mục Tra cứu nâng cao chứa danh sách tài sản và nhật ký license lưu trên máy chủ.

## Cách ly và giới hạn

- Mỗi Admin có một tài khoản USER thử nghiệm riêng, tên ghi rõ thử nghiệm. Tạo lại phiên sẽ thu hồi phiên và quyền thử cũ, không thay đổi người dùng thật.
- Phiên thử sống tối đa 20 phút, giới hạn ở tập được chọn và các endpoint playback/media/license. Không được dùng làm Admin, bật preview, gọi API tài khoản hay xem tập khác.
- Phiên được Admin cấp trực tiếp cho tài khoản tổng hợp không có TOTP; không phải mô phỏng đã nhập mã Authenticator. Token phiên chỉ nằm trong bộ nhớ trình duyệt, không đưa vào URL hoặc nhật ký xuất ra.
- Rời tập sẽ cố gắng kết thúc phiên; nếu đóng trình duyệt đột ngột hoặc mất mạng, thời hạn phía máy chủ vẫn có hiệu lực. Nhật ký và tài khoản thử có thể xuất hiện trong thống kê thực tế.
- Phép thử mã hóa kiểm tra một khung hình của phân đoạn đầu, không chứng nhận toàn bộ video. Mỗi tiến trình API chạy tối đa một phép thử mã hóa cùng lúc, mỗi lệnh FFmpeg giới hạn 30 giây.
- Sự kiện trình duyệt là bằng chứng hỗ trợ trình diễn, không phải chứng thực độc lập; đối chiếu thêm nhật ký máy chủ và phép giải mã. Lỗi hạ tầng phải được sửa, không coi mọi lỗi phát là bằng chứng DRM đúng.
- Thu hồi không lấy lại dữ liệu đã tải/giải mã. ClearKey phục vụ học tập, không thay thế Widevine/PlayReady/FairPlay và không ngăn quay màn hình.

## Thành phần mã nguồn

- `apps/video-worker/src/pipeline.ts`: chuyển mã, đóng gói CENC bằng Shaka Packager.
- `apps/api/src/drm-proof.ts`: giải mã đối chứng bằng FFmpeg, tạo khung hình bằng khóa đúng.
- `apps/api/src/drm-lab.controller.ts`: hồ sơ đầu ra và quản lý phiên USER thử nghiệm.
- `apps/api/src/context.ts`: xác thực, phạm vi phiên thử.
- `apps/api/src/playback.controller.ts`: kiểm tra quyền tại playback/media/license, từ chối license theo tình huống thử.
- `packages/ui/player.tsx`: Shaka Player, sự kiện thực tế và yêu cầu license qua EME.
- `apps/admin-web/app/drm-workflow.tsx`: giao diện trình diễn trong Admin.

Không cần migration mới. Các phiên dùng bảng UserSession, quyền dùng Entitlement; AuditLog lưu chủ sở hữu, phạm vi và thay đổi chính sách của phiên thử. Không lưu khóa thô trong các bản ghi này.
