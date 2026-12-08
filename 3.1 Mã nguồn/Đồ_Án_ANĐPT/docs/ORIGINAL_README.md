# WEB PHIM TÍCH HỢP DRM

**Đề tài chính:** Mô phỏng hệ thống DRM quy mô nhỏ bằng Shaka Player và ClearKey (đề tài số 2).

**Ý tưởng:** Xây dựng web phim gồm Admin Portal và User Portal. Video của từng tập được mã hóa trước khi phát hành. User mặc định chưa có quyền xem, có thể mở khóa cả bộ phim bằng yêu cầu được Admin duyệt hoặc bằng mã kích hoạt/QR do Admin cấp. Video vẫn được lưu dưới dạng mã hóa sau khi cấp quyền.

## 1. Luồng hoạt động của hệ thống (trọng tâm)

### 1.1. Luồng tổng thể

```mermaid
flowchart TD
    A[Admin tạo bộ phim và các tập] --> B[Upload video gốc]
    B --> C[FFmpeg chuyển mã video]
    C --> D[Shaka Packager đóng gói DASH và mã hóa]
    D --> E[Kiểm tra và phát hành]
    E --> F[User đăng nhập và chọn phim]
    F --> G{Đã có quyền xem hợp lệ?}
    G -->|Chưa| H{Phương thức mở khóa}
    H --> I[Gửi yêu cầu cho Admin]
    H --> J[Quét QR hoặc nhập mã]
    I --> K{Admin phê duyệt?}
    J --> L{Mã hợp lệ?}
    K -->|Không| M[Từ chối - phim vẫn khóa]
    L -->|Không| M
    K -->|Có| N[Cấp quyền xem cả bộ phim]
    L -->|Có| N
    N --> O[User chọn tập phim]
    G -->|Có| O
    O --> P{Backend kiểm tra quyền và phiên phát}
    P -->|Không hợp lệ| M
    P -->|Hợp lệ| Q[Shaka Player tải video mã hóa]
    Q --> R[ClearKey License Server kiểm tra và cấp khóa]
    R --> S[Trình duyệt giải mã và phát video]
    S --> T[Watermark phiên xem và nhật ký]
```

### 1.2. Luồng Admin: quản lý, mã hóa và phát hành phim

1. Admin đăng nhập; xác thực hai lớp (MFA/TOTP) nếu đã triển khai.
2. Tạo bộ phim, nhập thông tin, poster và danh sách tập.
3. Upload video gốc của từng tập vào kho lưu trữ riêng.
4. FFmpeg chuyển mã video; hệ thống sinh Key và KID riêng cho mỗi tài sản video.
5. Shaka Packager đóng gói MPEG-DASH, mã hóa CENC/AES-128 và tạo manifest MPD cùng các segment.
6. Lưu video đã mã hóa trong kho riêng, lưu khóa an toàn ở phía server.
7. Admin kiểm tra khả năng phát, xử lý lỗi nếu có và phát hành phim.
8. User thấy thông tin phim và danh sách tập, nhưng chưa được cấp quyền xem.

**Trạng thái video:** Chờ xử lý → Đang chuyển mã → Đang mã hóa → Sẵn sàng; nếu lỗi thì xử lý lại. Chỉ phát hành sau khi kiểm tra đạt.

### 1.3. Luồng User: yêu cầu mở khóa bộ phim

1. User đăng nhập, tìm kiếm và chọn bộ phim bị khóa.
2. User gửi yêu cầu cấp quyền xem cả bộ phim, không cần xin quyền từng tập.
3. Admin nhận yêu cầu, xem thông tin và lựa chọn:
   - **Phê duyệt:** Chọn thời hạn xem, hệ thống tạo quyền truy cập cho tài khoản.
   - **Từ chối:** Lưu lý do; phim vẫn bị khóa.
4. User theo dõi kết quả trong mục Yêu cầu của tôi.
5. Khi được duyệt, bộ phim xuất hiện trong thư viện đã mở khóa; User được xem các tập đã phát hành trong thời hạn cấp quyền.

Admin cũng có thể cấp trực tiếp, gia hạn hoặc thu hồi quyền. User không cần gửi lại yêu cầu mỗi lần xem. Không cho tạo yêu cầu chờ duyệt trùng lặp.

### 1.4. Luồng mở khóa tự động bằng QR Code hoặc mã kích hoạt

1. Admin chọn bộ phim cần cấp quyền.
2. Admin tạo mã kích hoạt và QR tương ứng, cấu hình số lượt sử dụng, hạn sử dụng mã, thời hạn xem và tài khoản nhận (nếu cần).
3. Admin gửi mã cho User. User đăng nhập, quét QR hoặc nhập mã và xác nhận kích hoạt.
4. Backend kiểm tra mã tồn tại, còn hạn, còn lượt, đúng đối tượng và chưa được tài khoản đó sử dụng.
5. Nếu hợp lệ, Backend ghi nhận lượt dùng và cấp quyền xem trong cùng một giao dịch database. Nếu không hợp lệ, từ chối cấp quyền.
6. User được mở khóa toàn bộ bộ phim, không cần chờ duyệt thủ công lần nữa.

Ví dụ đề xuất: mã có hiệu lực 24 giờ, dùng một lần, mở khóa bộ phim trong 7 ngày. Hai thời hạn này độc lập. QR chỉ chứa token kích hoạt ngẫu nhiên, không chứa khóa giải mã. Mã dùng một lần cần chống sử dụng đồng thời; ưu tiên ràng buộc tài khoản và giới hạn tần suất thử mã.

### 1.5. Luồng phát video bằng DRM (nghiệp vụ kỹ thuật cốt lõi)

```mermaid
sequenceDiagram
    actor U as User
    participant P as Shaka Player
    participant B as Backend
    participant S as Protected Media Gateway
    participant L as ClearKey License Server
    U->>P: Chọn tập phim
    P->>B: Yêu cầu tạo phiên phát
    B->>B: Kiểm tra tài khoản, quyền xem, thời hạn
    alt Không có quyền
        B-->>P: Từ chối phát (403)
    else Có quyền
        B-->>P: Phiên phát và quyền truy cập manifest
        P->>S: Tải MPD và encrypted segments
        S-->>P: Video mã hóa
        P->>L: EME license request + xác thực phiên
        L->>L: Kiểm tra quyền hiện tại và KID thuộc video
        L-->>P: ClearKey JWK response nếu hợp lệ
        P->>P: Trình duyệt giải mã và phát video
    end
```

- Backend kiểm tra quyền xem theo bộ phim, nhưng chỉ cấp khóa cho KID thuộc tập phim được yêu cầu hợp lệ.
- Kho video không công khai. Media gateway xác thực phiên hoặc signed access phải bảo vệ cả manifest và segment; chỉ bảo vệ manifest là chưa đủ.
- License Server trả khóa ClearKey qua HTTPS, không cache; không hardcode khóa trong frontend, không đưa khóa vào URL hoặc nhật ký.
- Video được giải mã tại trình duyệt khi phát, không tạo bản video đã giải mã trên server sau khi Admin duyệt.

### 1.6. Luồng hết hạn, thu hồi và hỗ trợ truy vết

| Tình huống | Hệ thống xử lý |
|---|---|
| Quyền xem hết hạn | Từ chối cấp phiên và khóa mới; User có thể xin gia hạn. |
| Admin thu hồi quyền hoặc khóa tài khoản | Đánh dấu phiên bị thu hồi; từ chối truy cập mới. |
| Mã kích hoạt hết hạn hoặc hết lượt | Không cho kích hoạt mới; quyền đã cấp vẫn tồn tại đến hạn nếu không bị thu hồi. |
| User đang xem | Hiển thị watermark chứa mã phiên giả danh; ghi nhật ký phát và cấp khóa. |
| Bản ghi có watermark bị phát tán | Admin đối chiếu mã phiên với nhật ký để hỗ trợ xác định nguồn rò rỉ. |

**Trạng thái quyền xem phía User:** Chưa cấp quyền → Đang chờ duyệt → Đã cấp quyền / Bị từ chối → Hết hạn / Bị thu hồi. Mở khóa bằng mã hợp lệ có thể chuyển trực tiếp sang Đã cấp quyền.

**Giới hạn:** ClearKey không đảm bảo thu hồi khóa đã bị trích xuất, video đã tải hoặc buffer. URL đã ký có thể còn hiệu lực đến hết TTL nếu không kiểm tra thu hồi. Watermark hiển thị có thể bị xóa hoặc giả mạo, không đủ để chứng minh hành vi phát tán.

## 2. Các đề tài bổ sung được áp dụng

| Đề tài trong danh sách giảng viên | Nội dung áp dụng vào web phim | Phạm vi |
|---|---|---|
| **Số 2 – Mô phỏng DRM quy mô nhỏ** | Shaka Packager, ClearKey License Server, Shaka Player; đóng gói, mã hóa và cấp phép phát. | Đề tài chính, bắt buộc. |
| **Số 12 – Kiểm soát truy cập, MFA** | RBAC Admin/User, mặc định từ chối, quyền xem theo bộ phim, phê duyệt hoặc kích hoạt QR, MFA/TOTP cho Admin. | Kiểm soát truy cập bắt buộc; MFA bổ trợ. |
| **Số 11 – Đánh giá lỗ hổng và bảo vệ hệ thống lưu trữ tài sản số** | Kiểm thử API cấp khóa, truy cập video trái quyền, truy cập API Admin, tái sử dụng mã QR và quyền hết hạn. | Kiểm thử bắt buộc trên hệ thống của dự án. |
| **Số 10 – Truy vết kẻ phát tán lậu bằng Fingerprinting** | Mã phiên xem, watermark hiển thị và nhật ký để hỗ trợ đối chiếu; nghiên cứu nhúng fingerprint vào video nếu đủ thời gian. | Chỉ áp dụng ý tưởng truy vết; fingerprinting thực sự là phần nâng cao. |

Signed URL/media gateway, kho lưu trữ riêng và audit log là các cơ chế hỗ trợ bảo mật. QR không phải thuật toán mã hóa. Không cần kết hợp thêm sinh trắc học hoặc VEA vì không phục vụ trực tiếp trọng tâm DRM của MVP.

## 3. Kiến thức và kỹ năng cần có

| Nhóm kỹ năng | Nội dung cần nắm | Công nghệ/công cụ đề xuất |
|---|---|---|
| DRM và mật mã học | AES-128, CENC, Key/KID, EME, cấp khóa và giới hạn ClearKey | Shaka Packager, Shaka Player, ClearKey |
| Video streaming | Transcoding, MPEG-DASH, MPD, segment, nhiều độ phân giải | FFmpeg |
| Backend và API | REST API, nghiệp vụ cấp quyền, License Server, xử lý lỗi | NestJS, TypeScript |
| Xác thực và phân quyền | Session/JWT, RBAC, Default Deny, entitlement, MFA/TOTP | Backend guards, thư viện TOTP |
| Frontend | Giao diện Admin/User, tích hợp trình phát, quét QR | Next.js, React, thư viện QR |
| Cơ sở dữ liệu | Quan hệ User–Series–Episode, quản lý quyền, transaction chống dùng mã trùng | PostgreSQL, Prisma |
| Bảo mật lưu trữ và triển khai | Private storage, signed access, bảo vệ khóa, HTTPS | MinIO, Nginx, Docker Compose |
| Watermark và giám sát | Mã phiên giả danh, đối chiếu nhật ký, giới hạn overlay | CSS/Canvas, audit logs |
| Kiểm thử bảo mật | Broken Access Control, IDOR, replay mã, quyền hết hạn | Postman, OWASP ZAP, integration tests |

**Thứ tự ưu tiên thực hiện:** Thử nghiệm mã hóa và phát video ClearKey trước → xây dựng luồng Admin phát hành và User xin quyền → bổ sung QR và kiểm thử → MFA, watermark và giám sát nếu còn thời gian.

Phạm vi đề xuất cho đồ án quy mô nhỏ, giả định video có quyền sử dụng/phân phối. Chưa xác định thời hạn nộp, nguồn lực hay trình duyệt demo; chưa phải hệ thống đã được triển khai và kiểm thử.
