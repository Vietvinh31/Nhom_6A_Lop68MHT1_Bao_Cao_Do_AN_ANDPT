# Nghiên cứu Fingerprinting, Watermark và IAM

## Ba khái niệm không thay thế nhau

| Cơ chế               | Nhận diện           | Vị trí              | Giới hạn                       |
| -------------------- | ------------------- | ------------------- | ------------------------------ |
| Dynamic watermark CN | Phiên xem           | DOM phía trên video | Có thể ẩn/xóa/giả mạo          |
| Embedded fingerprint | Người nhận bản sao  | Hệ số DCT luminance | Bản mẫu, chưa chống thông đồng |
| Owner watermark      | Chủ sở hữu nội dung | Ảnh nghiên cứu      | Không xác định người phát tán  |

DRM vẫn kiểm soát license/media. Fingerprinting không thay entitlement và watermark không thay mã hóa.

## DCT_PAIR_V1 đã triển khai

Chuẩn hóa ảnh/frame về 512×512 để trích kênh Y. Chia 4096 block 8×8, biến đổi DCT trực chuẩn. Điều chỉnh chênh lệch hai hệ số (2,3)/(3,2) theo bit, với độ mạnh 32. Mỗi packet 64 bit gồm domain 16 bit (`CF` recipient, `CO` owner), mã 32 bit và CRC16; lặp 64 lần theo thứ tự block giả ngẫu nhiên cố định. Chênh lệch ảnh được đưa về độ phân giải gốc; chỉ kênh Y thay đổi.

Khi trích xuất, lấy trung bình phiếu theo vị trí bit; video lấy tối đa 16 frame. Chỉ đối chiếu khi domain và CRC đúng. Công thức DCT dựa trên cơ sở cosine trực chuẩn; đối chiếu [OpenCV array operations / DCT](https://docs.opencv.org/4.13.0/d2/de8/group__core__array.html).

Đây là thiết kế thí nghiệm của project, không triển khai một mã chống thông đồng đã được chứng minh. Vị trí và tham số công khai; CRC phát hiện lỗi, không xác thực nguồn. Người biết thuật toán có thể nhúng mã giả. Không dùng kết quả làm bằng chứng pháp lý độc lập.

Pipeline recipient: source demo → DCT mọi frame → H.264/AAC 480p → đo trích xuất sau biến đổi → CENC `clear_lead=0` → kiểm tra decode → private media. License chọn KID đúng variant gắn User/Episode/PlaybackSession, không trả cả danh sách key.

## DCT so với DWT

DWT 2D phân rã thành thành phần xấp xỉ và các chi tiết ngang/dọc/chéo; `dwt2/idwt2` của PyWavelets cung cấp cặp biến đổi/khôi phục. Có thể nghiên cứu nhúng ở các dải chi tiết, nhưng cần chọn wavelet, mức phân rã và đồng bộ hình học. [PyWavelets 2D DWT](https://pywavelets.readthedocs.io/en/latest/ref/2d-dwt-and-idwt.html).

Project chọn DCT để có pipeline thử nghiệm đơn giản, cùng thuật toán cho ảnh và video. **Chưa triển khai/thử nghiệm DWT**, không tuyên bố ưu thế độ bền giữa hai phương pháp từ dữ liệu hiện có.

## Phương pháp đo

- PSNR: `10 log10(255²/MSE)`, ảnh RGB/BGR cùng kích thước. Infinity được biểu diễn null nếu MSE=0.
- SSIM: luminance grayscale, Gaussian 11×11 sigma 1.5, C1=(0.01×255)², C2=(0.03×255)².
- Bit accuracy: số bit đúng / 64 trong ảnh.
- Identification: domain + CRC hợp lệ và code đúng toàn bộ, khác với chỉ có một phần bit đúng.
- Success rate: số phép biến đổi nhận dạng đúng / số phép thử. Đây là tỷ lệ trên mẫu nhỏ, không ước lượng thống kê cho mọi phim.
- PSNR/SSIM video được lấy trên các frame mẫu trước nén H.264; không gọi đây là chất lượng toàn bộ pipeline. Với crop ảnh, ảnh biến đổi được resize về kích thước gốc để tính chỉ số; sai lệch hình học làm các chỉ số thấp hơn.

Ảnh lab: original, JPEG Q50, resize 50%, crop khoảng 10%. Video: H.264 CRF20 480p, tái nén CRF32, resize 360p + CRF32, crop 10% + CRF32. Hai phép video sau kết hợp cả biến đổi và nén, không phải thí nghiệm cô lập nguyên nhân. Kết quả chi tiết trong [báo cáo](VERIFICATION.md).

## Keycloak — phương án chuyển đổi, chưa triển khai

Keycloak cung cấp OpenID Connect discovery, authorization, token và logout endpoints. Tài liệu gốc: [OIDC layers](https://www.keycloak.org/securing-apps/oidc-layers).

Đề xuất nếu mở rộng tổ chức: thay login/password/TOTP của Nest bằng OIDC Authorization Code + PKCE; backend xác minh issuer/audience/nonce/state và ánh xạ subject sang User nội bộ. Entitlement, playback, fingerprint và license vẫn nằm ở ComNgon. Cần mapping vai trò, logout/backchannel và kế hoạch di chuyển account; không chạy hai nguồn mật khẩu đồng thời trong MVP. Đây là phương án kiến trúc, chưa có kết quả triển khai Keycloak.
