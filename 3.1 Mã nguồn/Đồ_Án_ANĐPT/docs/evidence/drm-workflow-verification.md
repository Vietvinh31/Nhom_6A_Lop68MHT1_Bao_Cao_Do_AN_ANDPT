# Kiểm chứng thay đổi quy trình DRM — 07/12/2026

Kết quả thực chạy trong môi trường Windows local của dự án:

| Kiểm tra | Kết quả |
|---|---|
| TypeScript backend/tests/User/Admin, ESLint | Đạt |
| Jest | 4/4 đạt |
| Build backend và production build hai Next apps | Đạt |
| `tests/integration.ts` | 40/40 đạt |
| `tests/permanent-activation.ts` | Đạt, gồm đổi mã đồng thời và ranh giới DRM |
| `drm-center.spec.ts` + `drm-workflow.spec.ts` | 5/5 đạt |
| Chạy lại `drm-workflow.spec.ts` sau chỉnh bố cục/nhật ký | 2/2 đạt |
| `clear-video.spec.ts` | 2/2 đạt, video clear phát thật và không gọi license |
| `demo-usability.spec.ts` chạy riêng cuối cùng | 2/2 đạt |
| Typecheck Admin, lint phần chỉnh cuối và diff whitespace | Đạt |

Đã kiểm tra ảnh desktop/mobile: không tràn ngang ở 390px. Các ảnh minh họa tại `drm-workflow-desktop.png`, `drm-workflow-mobile.png`, `drm-proof-screen.png` là từ trình duyệt chạy ứng dụng thật.

Phép thử bao gồm USER không quyền, cấp quyền và phát thật với `org.w3.clearkey`, server từ chối license mặc dù đã cấp quyền, thu hồi, KID sai, CSRF sai, cấm preview Admin/tập khác/API tài khoản, không gỡ được phạm vi thử bằng cách chuyển token sang cookie và chặn sau đóng phiên. Hồ sơ/JSON xuất ra không có khóa hoặc token. Phép giải mã đúng tạo ảnh JPEG từ phân đoạn mã hóa.

Các lỗi phát hiện và đã xử lý: phản hồi tạo lab từng ghi đè CSRF Admin (đổi thành trường `labCsrf` riêng); kiểm thử cũ tìm ô tìm kiếm DRM đã bị ẩn (khôi phục tìm kiếm có chức năng); phép kiểm tra HTTP license sửa theo trạng thái 201 thực tế của API. Một lần chạy song song Playwright tranh chấp thư mục trace, gây ENOENT lúc đóng context; chạy lại demo-usability riêng đạt 2/2. Không coi lần chạy lỗi là đạt.

Chưa chạy lại toàn bộ bộ nghiên cứu watermark/fingerprinting, toàn bộ full-suite, kiểm thử tải hay môi trường production. Chưa kiểm chứng S3/HTTPS/reverse proxy ngoài cấu hình local. Không có migration mới, không thay `.env`, không xóa video hoặc dữ liệu người dùng. ClearKey vẫn là mô phỏng giáo dục.
