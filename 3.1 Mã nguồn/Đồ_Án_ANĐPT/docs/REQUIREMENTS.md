# MASTER PROMPT — COMNGON STREAMING PLATFORM

## 1. Vai trò

Bạn là một Senior Full-stack Software Engineer, Software Architect, UI/UX Designer và Cybersecurity Engineer có kinh nghiệm về Video Streaming, Digital Rights Management (DRM) và hệ thống bảo vệ nội dung số.

Nhiệm vụ của bạn là thiết kế và xây dựng hoàn chỉnh một nền tảng xem phim trực tuyến có tên **ComNgon**, phục vụ mục đích nghiên cứu, học tập và bảo vệ đồ án An toàn thông tin.

Không chỉ xây dựng giao diện tĩnh hoặc website CRUD thông thường. Hãy xây dựng hệ thống có nghiệp vụ thực tế, cơ sở dữ liệu, Backend, Frontend, xử lý video, mã hóa và kiểm soát quyền phát nội dung.

## 2. Tổng quan dự án

- Tên thương hiệu: ComNgon.
- Loại sản phẩm: Secure Video Streaming Platform.
- Ngôn ngữ mặc định: Tiếng Việt.
- Hỗ trợ giao diện tiếng Anh.
- Đối tượng sử dụng: Admin và User.
- Công nghệ DRM chính: ClearKey.
- Video Player: Shaka Player.
- Video Packaging: Shaka Packager.
- Video Streaming: MPEG-DASH.
- Mô hình bảo mật: Defense in Depth và Default Deny.

Mục tiêu cốt lõi:

- Toàn bộ video phim được mã hóa trước khi phát hành.
- Người dùng mặc định không có quyền xem phim.
- Người dùng được cấp quyền thông qua Admin phê duyệt, nhập mã kích hoạt hoặc quét QR Code.
- Quyền xem được cấp theo toàn bộ bộ phim, không phải từng tập.
- Backend xác thực quyền trước khi cấp khóa ClearKey.
- Hỗ trợ giám sát, kiểm soát truy cập và truy vết nguồn phát tán nội dung.

Chỉ sử dụng video mẫu tự sản xuất, thuộc phạm vi công cộng hoặc được cấp phép phù hợp.

## 3. Nguyên tắc thiết kế giao diện

Sử dụng ba hình ảnh mockup được cung cấp làm tài liệu tham chiếu chính.

### Design System

- Phong cách: Modern Cinematic, Premium, Minimalist.
- Dark Mode làm giao diện mặc định.
- Màu cam làm màu nhận diện thương hiệu.
- Màu nền: #0C0F14.
- Màu surface: #151922.
- Màu primary: #FF8A34.
- Màu chữ chính: #F5F5F5.
- Màu chữ phụ: #9CA3AF.
- Màu thành công: #22C55E.
- Màu cảnh báo: #F59E0B.
- Màu lỗi: #EF4444.
- Font chữ: Be Vietnam Pro hoặc Inter.
- Icon: Lucide Icons.
- Border radius: 8–16px tùy thành phần.

### Logo

Thiết kế logo ComNgon dưới dạng SVG có thể tái sử dụng.

Logo kết hợp:

- Hình bát cơm cách điệu.
- Đôi đũa.
- Biểu tượng Play.
- Phần chữ Com màu kem hoặc trắng.
- Phần chữ Ngon màu cam.

Logo cần có phiên bản đầy đủ, phiên bản icon và favicon.

Sử dụng thống nhất một logo trong tất cả giao diện.

### Yêu cầu UI/UX

- Không sao chép nguyên mẫu giao diện Netflix.
- Không sử dụng quá nhiều gradient hoặc hiệu ứng phát sáng.
- Giao diện User mang tính điện ảnh.
- Giao diện Admin mang tính quản trị SaaS chuyên nghiệp.
- Responsive trên desktop, tablet và mobile.
- Có loading skeleton, empty state, error state, toast notification và confirmation dialog.
- Các nút phải thực hiện chức năng thực tế.
- Không tạo các nút giả hoặc dữ liệu giả mà không ghi rõ.

## 4. Kiến trúc hệ thống

Sử dụng kiến trúc Modular Monolith kết hợp Background Worker để xử lý video.

Đề xuất tổ chức dưới dạng monorepo:

```text
ComNgon/
├── apps/
│   ├── user-web/
│   ├── admin-web/
│   ├── api/
│   └── video-worker/
├── packages/
│   ├── ui/
│   ├── types/
│   ├── config/
│   └── database/
├── infrastructure/
├── tests/
├── docs/
├── docker-compose.yml
├── .env.example
├── AGENTS.md
└── README.md
```

Hai website User và Admin phải độc lập về giao diện, đường dẫn và quyền truy cập, nhưng sử dụng chung Backend và Database.

Không triển khai Kubernetes hoặc Microservices trong phiên bản đầu tiên.

## 5. Technology Stack

| Thành phần | Công nghệ |
|---|---|
| User Frontend | Next.js, TypeScript |
| Admin Frontend | Next.js, TypeScript |
| UI | Tailwind CSS, shadcn/ui |
| Backend | NestJS |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | Secure HttpOnly Cookie / Session |
| Authorization | RBAC và Entitlement |
| Background Queue | BullMQ |
| Queue Storage | Redis |
| Video Transcoding | FFmpeg |
| Video Packaging | Shaka Packager |
| Video Player | Shaka Player |
| DRM | ClearKey |
| Encryption | AES-128, CENC |
| Streaming | MPEG-DASH |
| Storage | MinIO |
| MFA | TOTP |
| QR Code | QRCode và thư viện quét QR phù hợp |
| Reverse Proxy | Nginx |
| Deployment | Docker Compose |
| Unit Testing | Jest |
| E2E Testing | Playwright |
| Security Testing | OWASP ZAP |

Sử dụng các phiên bản ổn định, tương thích với nhau. Kiểm tra tài liệu chính thức trước khi sử dụng API của thư viện.

## 6. Authentication — Đăng nhập và đăng ký

Xây dựng các trang:

- Đăng nhập User.
- Đăng ký User.
- Quên mật khẩu.
- Đặt lại mật khẩu.
- Đăng nhập Admin.
- Xác thực MFA dành cho Admin.
- Quản lý tài khoản.
- Đăng xuất.

### Quy tắc nghiệp vụ

- Tài khoản đăng ký mới mặc định có role USER.
- Không cho phép tự đăng ký tài khoản Admin.
- Admin được khởi tạo thông qua seed hoặc quy trình quản trị an toàn.
- Backend phải xác thực role, không dựa vào role do Frontend gửi lên.
- Mật khẩu phải được hash bằng Argon2id hoặc bcrypt.
- Có rate limiting cho đăng nhập.
- Hỗ trợ thu hồi phiên đăng nhập.
- Bảo vệ CSRF khi sử dụng xác thực bằng cookie.
- Không lưu mật khẩu hoặc token nhạy cảm trong localStorage.

## 7. User Portal

### Các trang chính

1. Trang chủ.
2. Khám phá phim.
3. Tìm kiếm phim.
4. Chi tiết bộ phim.
5. Danh sách tập phim.
6. Phim đã mở khóa.
7. Yêu cầu của tôi.
8. Nhập mã kích hoạt.
9. Quét QR Code.
10. Trình phát phim.
11. Lịch sử xem.
12. Danh sách yêu thích.
13. Quản lý tài khoản.
14. Thông báo.

### Trang chủ

Hiển thị:

- Hero Banner.
- Phim nổi bật.
- Phim mới cập nhật.
- Phim phổ biến.
- Phim đã mở khóa.
- Tiếp tục xem.
- Danh mục phim.
- Trạng thái quyền xem trên từng phim.

### Trang chi tiết phim

Hiển thị:

- Poster.
- Backdrop.
- Tên phim.
- Mô tả.
- Thể loại.
- Năm phát hành.
- Quốc gia.
- Diễn viên.
- Tổng số tập.
- Danh sách tập.
- Trailer nếu có.
- Trạng thái quyền xem.
- Thời hạn quyền xem.

Nếu User chưa có quyền xem, hiển thị ba lựa chọn:

- Gửi yêu cầu mở khóa.
- Nhập mã kích hoạt.
- Quét QR Code.

Không cho phép phát video khi chưa có quyền.

### Trạng thái quyền xem

- LOCKED: Chưa có quyền.
- PENDING: Đang chờ duyệt.
- ACTIVE: Đã được cấp quyền.
- REJECTED: Yêu cầu bị từ chối.
- EXPIRED: Quyền xem hết hạn.
- REVOKED: Quyền xem bị thu hồi.

Tách trạng thái yêu cầu và trạng thái quyền xem trong Database. Trạng thái hiển thị trên UI được tổng hợp từ hai nghiệp vụ này.

## 8. Admin Portal

Xây dựng sidebar gồm:

### Dashboard

- Tổng số người dùng.
- Tổng số phim và tập phim.
- Số video đã mã hóa.
- Số yêu cầu đang chờ duyệt.
- Số quyền xem đang hoạt động.
- Số phiên xem.
- Thống kê yêu cầu cấp khóa.
- Biểu đồ lượt xem.
- Dung lượng lưu trữ.
- Hoạt động gần đây.

### Quản lý phim

- Thêm, sửa, xóa mềm phim.
- Quản lý phim lẻ và phim bộ.
- Quản lý mùa phim và tập phim.
- Quản lý poster, backdrop, trailer.
- Quản lý danh mục và metadata.
- Upload video.
- Preview video.
- Publish và Unpublish.

### Xử lý video

- Quản lý hàng đợi xử lý video.
- Theo dõi tiến độ upload.
- Theo dõi transcoding.
- Theo dõi packaging.
- Theo dõi encryption.
- Xem lỗi xử lý.
- Retry tác vụ thất bại.
- Kiểm tra video trước khi phát hành.

### Yêu cầu mở khóa

- Danh sách yêu cầu.
- Lọc theo trạng thái.
- Xem thông tin User và bộ phim.
- Phê duyệt.
- Từ chối và nhập lý do.
- Duyệt hàng loạt.
- Thiết lập thời hạn xem.
- Ghi nhật ký người thực hiện.

### Mã kích hoạt

- Tạo mã kích hoạt.
- Sinh QR Code tương ứng.
- Chọn bộ phim được mở khóa.
- Giới hạn số lượt sử dụng.
- Thiết lập thời hạn của mã.
- Thiết lập thời hạn quyền xem.
- Giới hạn đối tượng sử dụng nếu cần.
- Theo dõi lịch sử kích hoạt.
- Vô hiệu hóa mã.

### Quản lý quyền xem

- Danh sách User đã được cấp quyền.
- Cấp quyền trực tiếp.
- Gia hạn quyền.
- Thu hồi quyền.
- Lọc theo User hoặc bộ phim.
- Xem nguồn cấp quyền.

### DRM & License

- Danh sách video được mã hóa.
- Quản lý Key ID và phiên bản khóa.
- Trạng thái mã hóa.
- Theo dõi yêu cầu cấp khóa.
- Thống kê yêu cầu thành công và thất bại.
- Preview nội dung mã hóa.
- Quản lý chính sách truy cập.
- Không hiển thị khóa giải mã thô trên giao diện.

### Quản lý người dùng

- Danh sách tài khoản.
- Tìm kiếm người dùng.
- Khóa và mở khóa tài khoản.
- Quản lý quyền truy cập.
- Theo dõi phiên đăng nhập.
- Thu hồi phiên đăng nhập.

### Nhật ký bảo mật

- Login logs.
- Access request logs.
- Activation logs.
- DRM license logs.
- Playback session logs.
- Admin audit logs.

## 9. LUỒNG HOẠT ĐỘNG CỐT LÕI

Đây là phần quan trọng nhất của toàn bộ dự án. Ưu tiên hoàn thiện nghiệp vụ này trước các tính năng trang trí.

### Flow 01 — Đăng ký và đăng nhập

```mermaid
flowchart TD
    A[Truy cập ComNgon] --> B{Có tài khoản?}
    B -->|Không| C[Đăng ký User]
    B -->|Có| D[Đăng nhập]
    C --> D
    D --> E{Xác thực thành công?}
    E -->|Không| F[Thông báo lỗi]
    E -->|Có| G{Role}
    G -->|USER| H[User Portal]
    G -->|ADMIN| I[Xác thực MFA]
    I --> J[Admin Portal]
```

### Flow 02 — Admin upload và mã hóa phim

```mermaid
flowchart TD
    A[Admin tạo bộ phim] --> B[Tạo các tập phim]
    B --> C[Upload video gốc]
    C --> D[Đưa vào Processing Queue]
    D --> E[FFmpeg Transcoding]
    E --> F[Sinh Key và KID]
    F --> G[Shaka Packager]
    G --> H[Mã hóa AES-128 CENC]
    H --> I[Tạo DASH Manifest và Segments]
    I --> J[Private Storage]
    J --> K[Admin kiểm tra video]
    K --> L{Kiểm tra đạt?}
    L -->|Không| M[Khắc phục và xử lý lại]
    M --> D
    L -->|Có| N[Publish]
    N --> O[Hiển thị phim cho User]
```

Yêu cầu:

- Hỗ trợ tối thiểu 480p và 720p.
- Chỉ tạo độ phân giải cao hơn nếu video nguồn phù hợp.
- Mỗi tập phim có Key/KID riêng theo thiết kế MVP.
- Sử dụng bộ sinh số ngẫu nhiên an toàn cho khóa.
- Video gốc phải được lưu riêng tư.
- Video sau khi đóng gói vẫn luôn ở trạng thái mã hóa.
- Không truyền video gốc trực tiếp cho User.
- Chỉ phát hành khi quá trình xử lý và kiểm tra hoàn tất.

### Flow 03 — Mở khóa bằng Admin phê duyệt

```mermaid
sequenceDiagram
    participant U as User
    participant B as Backend
    participant A as Admin
    participant D as Database

    U->>B: Gửi yêu cầu xem bộ phim
    B->>D: Tạo Access Request
    B-->>U: Pending
    A->>B: Xem yêu cầu
    A->>B: Phê duyệt hoặc từ chối
    B->>D: Cập nhật trạng thái
    alt Phê duyệt
        B->>D: Tạo Entitlement
        B-->>U: Thông báo đã mở khóa
    else Từ chối
        B-->>U: Thông báo và lý do
    end
```

Quyền xem được cấp cho toàn bộ bộ phim.

Ví dụ:

- User A yêu cầu xem Series A gồm 12 tập.
- Admin phê duyệt thời hạn 7 ngày.
- User A có quyền xem tất cả các tập đã phát hành của Series A trong thời hạn đó.
- Không cần yêu cầu lại khi chuyển tập.

Không cho phép tạo nhiều yêu cầu đang chờ duyệt trùng nhau.

### Flow 04 — Mở khóa bằng QR Code hoặc Activation Code

```mermaid
flowchart TD
    A[Admin tạo mã kích hoạt] --> B[Chọn bộ phim]
    B --> C[Cấu hình số lượt và thời hạn]
    C --> D[Sinh mã ngẫu nhiên và QR]
    D --> E[User đăng nhập]
    E --> F[Quét QR hoặc nhập mã]
    F --> G{Backend xác thực mã}
    G -->|Không hợp lệ| H[Thông báo lỗi]
    G -->|Hợp lệ| I[Tạo Entitlement]
    I --> J[Ghi nhận lượt sử dụng]
    J --> K[Mở khóa bộ phim]
```

Yêu cầu bảo mật:

- QR Code không chứa khóa ClearKey.
- QR chỉ chứa mã kích hoạt hoặc URL chứa token ngẫu nhiên.
- Mã phải khó đoán và có đủ entropy.
- Mặc định mã sử dụng một lần.
- Hỗ trợ mã nhiều lượt nếu Admin cấu hình.
- Kiểm tra hạn sử dụng, số lượt, phạm vi và trạng thái mã.
- Sử dụng Database Transaction để tránh hai User cùng sử dụng mã một lần.
- Không cho phép một User kích hoạt lặp lại để kéo dài quyền trái phép.
- Phân biệt thời hạn mã với thời hạn quyền xem.
- Không ghi mã bí mật đầy đủ vào log.

### Flow 05 — Phát video DRM

```mermaid
sequenceDiagram
    participant U as User
    participant P as Shaka Player
    participant B as Backend
    participant S as Private Storage
    participant L as ClearKey License Service

    U->>B: Yêu cầu xem tập phim
    B->>B: Kiểm tra tài khoản và Entitlement
    alt Không có quyền
        B-->>U: Access Denied
    else Có quyền
        B-->>U: Playback Session và Manifest URL
        P->>S: Tải Manifest và Segments mã hóa
        S-->>P: Encrypted Content
        P->>L: License Request chứa KID
        L->>B: Kiểm tra quyền và phiên xem
        B-->>L: Kết quả xác thực
        L-->>P: ClearKey License nếu hợp lệ
        P->>P: Giải mã bằng EME/CDM
        P-->>U: Phát video
    end
```

Yêu cầu kỹ thuật:

- Sử dụng Shaka Player và ClearKey key system `org.w3.clearkey`.
- Tích hợp EME.
- Xây dựng ClearKey License Endpoint tương thích định dạng yêu cầu và phản hồi ClearKey.
- Kiểm tra quyền đối với từng KID được yêu cầu.
- KID phải thuộc đúng video và playback session được cấp.
- Không hardcode ClearKey trong Frontend.
- Không đưa khóa vào manifest, URL hoặc log.
- Không tạo endpoint công khai trả về toàn bộ danh sách khóa.
- Sử dụng HTTPS trong môi trường triển khai.
- Có thông báo khi trình duyệt không hỗ trợ EME.
- Bảo vệ cả manifest và các media segment bằng cơ chế truy cập có thời hạn.
- Không chỉ ký URL manifest mà bỏ qua quyền truy cập segment.

### Flow 06 — Hết hạn và thu hồi quyền

Khi quyền xem hết hạn hoặc Admin thu hồi:

1. Entitlement chuyển trạng thái tương ứng.
2. Backend từ chối tạo playback session mới.
3. License Service từ chối cấp khóa mới.
4. Từ chối làm mới quyền truy cập media.
5. User được thông báo.
6. Ghi nhận Audit Log.

Không tuyên bố rằng ClearKey có thể thu hồi khóa đã bị trích xuất hoặc dừng ngay lập tức mọi nội dung đã được giải mã và tải trước.

### Flow 07 — Watermark và hỗ trợ truy vết

Khi bắt đầu phiên xem:

1. Backend tạo Playback Session ID.
2. Sinh mã định danh watermark cho phiên.
3. Shaka Player hiển thị watermark trên video.
4. Watermark thay đổi vị trí theo khoảng thời gian.
5. Backend lưu liên kết giữa User, Session và Video.
6. Admin có thể tìm kiếm mã watermark để đối chiếu nguồn rò rỉ.

Chỉ sử dụng mã định danh giả danh tính, không hiển thị email, địa chỉ IP hoặc thông tin cá nhân trực tiếp trên video.

Watermark overlay chỉ là cơ chế răn đe và hỗ trợ truy vết cơ bản, không phải Forensic Watermarking hoặc Traitor Tracing hoàn chỉnh.

## 10. Các đề tài bảo mật bổ sung

### Đề tài số 2 — DRM (trọng tâm)

- AES-128/CENC.
- Key Management.
- Shaka Packager.
- Shaka Player.
- ClearKey License Service.
- EME.
- MPEG-DASH.

### Đề tài số 12 — Access Control và MFA

- Role-Based Access Control.
- Default Deny.
- Entitlement Management.
- MFA bằng TOTP cho Admin.
- Session Management.
- Authorization.
- QR Code và Activation Code.

Có thể nghiên cứu Keycloak như phương án nâng cao, nhưng không bắt buộc sử dụng trong MVP.

### Đề tài số 10 — Traitor Tracing

Triển khai ở mức mô phỏng hỗ trợ truy vết:

- Dynamic Watermark.
- User/Session Fingerprint Identifier.
- Playback Logging.
- Tra cứu nguồn phát tán theo mã định danh.

Nếu còn đủ thời gian, nghiên cứu nhúng dấu vân tay trực tiếp vào nội dung video.

### Đề tài số 11 — Đánh giá lỗ hổng bảo mật

- Kiểm thử Authentication.
- Kiểm thử Authorization.
- Broken Access Control.
- IDOR/BOLA.
- QR Code Replay.
- Race Condition.
- Session Security.
- Direct Media Access.
- License Endpoint Security.
- Key Exposure.

Chỉ thực hiện security testing trên hệ thống ComNgon và môi trường thử nghiệm được phép.

## 11. Database Design

Thiết kế schema tối thiểu gồm các bảng:

| Bảng | Chức năng |
|---|---|
| users | Tài khoản |
| roles | Vai trò |
| user_sessions | Phiên đăng nhập |
| movies | Thông tin phim |
| seasons | Mùa phim |
| episodes | Tập phim |
| genres | Thể loại |
| movie_genres | Quan hệ phim và thể loại |
| video_assets | Tài nguyên video |
| video_processing_jobs | Tác vụ xử lý |
| drm_keys | Khóa mã hóa và KID |
| access_requests | Yêu cầu mở khóa |
| entitlements | Quyền xem |
| activation_codes | Mã kích hoạt |
| code_redemptions | Lịch sử sử dụng mã |
| playback_sessions | Phiên xem |
| license_logs | Nhật ký cấp khóa |
| watch_history | Lịch sử xem |
| favorites | Danh sách yêu thích |
| notifications | Thông báo |
| audit_logs | Nhật ký quản trị |

Bảng entitlements là nguồn dữ liệu chính để xác định User có quyền xem phim hay không.

Một entitlement tối thiểu cần có:

- id.
- user_id.
- movie_id.
- source_type.
- source_id.
- granted_at.
- starts_at.
- expires_at.
- revoked_at.
- granted_by.
- created_at.
- updated_at.

Sử dụng Foreign Key, Unique Constraint, Index và Transaction phù hợp.

Lưu khóa DRM dưới dạng được bảo vệ bằng cơ chế mã hóa khóa phù hợp. Không lưu khóa thô trong source code. Không lưu master key cùng dữ liệu khóa trong Database.

## 12. Security Requirements

Áp dụng bảo mật đa lớp:

1. Authentication.
2. MFA.
3. RBAC.
4. Entitlement-Based Access Control.
5. Activation Code Validation.
6. Private Storage.
7. Signed Media Access.
8. DRM Encryption.
9. Watermark.
10. Audit Logging.

Yêu cầu bắt buộc:

- Validate dữ liệu đầu vào.
- Không tin tưởng dữ liệu Frontend.
- Kiểm tra quyền trên tất cả API cần bảo vệ.
- Chống SQL Injection.
- Giảm thiểu XSS.
- Bảo vệ CSRF.
- Rate limiting.
- Secure Cookie.
- Security Headers.
- CORS đúng phạm vi.
- File Upload Validation.
- Giới hạn kích thước file.
- Không để lộ secret trong Git.
- Không ghi khóa DRM, mật khẩu hoặc token vào log.
- Không cấp khóa cho video chưa được cấp quyền.
- Không cho User truy cập API Admin.
- Giới hạn số phiên xem đồng thời theo cấu hình.
- Không thực thi lệnh FFmpeg hoặc Shaka Packager bằng cách nối trực tiếp dữ liệu User vào shell command.

## 13. API Requirements

Thiết kế REST API theo từng module.

Ví dụ:

```text
/api/v1/auth
/api/v1/users
/api/v1/movies
/api/v1/episodes
/api/v1/media
/api/v1/processing-jobs
/api/v1/access-requests
/api/v1/entitlements
/api/v1/activation-codes
/api/v1/playback
/api/v1/drm/clearkey/license
/api/v1/notifications
/api/v1/audit-logs
```

Cung cấp Swagger/OpenAPI.

Các API có pagination, filtering, sorting và error response thống nhất khi phù hợp.

## 14. Testing Requirements

Phải có các test case thực tế:

| Test case | Kết quả kỳ vọng |
|---|---|
| User chưa đăng nhập yêu cầu phát phim | Bị từ chối |
| User chưa có quyền yêu cầu khóa | Bị từ chối |
| Admin phê duyệt | User được cấp quyền |
| User xem tập thuộc phim đã mở khóa | Thành công |
| User yêu cầu KID thuộc phim khác | Bị từ chối |
| Activation Code hợp lệ | Cấp quyền thành công |
| Activation Code hết hạn | Bị từ chối |
| Tái sử dụng mã một lần | Bị từ chối |
| Hai User kích hoạt đồng thời | Không vượt số lượt cho phép |
| User truy cập Admin API | Bị từ chối |
| Quyền xem hết hạn | Không cấp phiên và khóa mới |
| Admin thu hồi quyền | Không cấp quyền phát mới |
| Truy cập trực tiếp Private Storage | Bị từ chối |
| Media token hết hạn | Không truy xuất được media mới |
| Video mã hóa không có khóa hợp lệ | Không giải mã được |
| Video mã hóa có khóa hợp lệ | Phát thành công |
| Truy xuất watermark | Đối chiếu được phiên xem |

Viết Unit Test, Integration Test và End-to-End Test cho các nghiệp vụ quan trọng.

Không đánh dấu test thành công nếu chưa thực sự chạy.

## 15. Thứ tự triển khai

Không xây dựng tất cả chức năng cùng lúc.

### Phase 0 — DRM Proof of Concept

- Cài đặt FFmpeg.
- Cài đặt Shaka Packager.
- Chuẩn bị video mẫu.
- Transcode video.
- Mã hóa CENC.
- Tạo MPEG-DASH Manifest.
- Phát video bằng Shaka Player.
- Xây dựng ClearKey License Endpoint.
- Kiểm tra video có khóa và không có khóa.

Đây là điều kiện kỹ thuật tiên quyết.

### Phase 1 — Project Foundation

- Khởi tạo monorepo.
- Docker Compose.
- PostgreSQL.
- Prisma.
- Backend.
- User Frontend.
- Admin Frontend.
- Design System.
- Authentication.
- RBAC.

### Phase 2 — Content Management

- Quản lý phim.
- Quản lý tập phim.
- Upload video.
- Video Processing Queue.
- FFmpeg.
- Shaka Packager.
- Private Storage.
- Publish/Unpublish.

### Phase 3 — User Portal

- Trang chủ.
- Khám phá.
- Tìm kiếm.
- Chi tiết phim.
- Danh sách tập.
- Trạng thái khóa.
- Lịch sử xem.
- Responsive UI.

### Phase 4 — Access Management

- Access Request.
- Admin Approval.
- Entitlement.
- Activation Code.
- QR Code.
- Hết hạn và thu hồi quyền.
- Notification.

### Phase 5 — DRM Integration

- Playback Authorization.
- Signed Media Access.
- ClearKey License Service.
- Shaka Player.
- Playback Sessions.
- License Logs.
- Tích hợp với Entitlement.

### Phase 6 — Advanced Security

- MFA.
- Dynamic Watermark.
- Session Limit.
- Audit Logs.
- Security Monitoring.
- Rate Limiting.

### Phase 7 — Testing and Documentation

- Unit Testing.
- Integration Testing.
- E2E Testing.
- Security Testing.
- OWASP ZAP.
- Kiểm tra responsive.
- Kiểm tra hiệu năng.
- Hoàn thiện README.
- Tài liệu hướng dẫn bảo vệ đồ án.

## 16. Các kỹ năng và kiến thức cần thể hiện

Dự án phải thể hiện được kiến thức về:

- Full-stack Web Development.
- Software Architecture.
- Database Design.
- REST API Design.
- Authentication và Authorization.
- Cryptography.
- Digital Rights Management.
- Video Streaming.
- Media Transcoding.
- Background Job Processing.
- Secure Storage.
- Access Control.
- Multi-factor Authentication.
- Watermarking.
- Cybersecurity Testing.
- Docker và DevOps.
- Software Testing.

## 17. Giới hạn phạm vi

Không triển khai trong MVP:

- Thanh toán.
- Subscription trả phí.
- Quảng cáo.
- AI Recommendation.
- Chatbot.
- Livestream.
- Ứng dụng mobile native.
- Smart TV.
- Kubernetes.
- Microservices.
- DRM thương mại Widevine, FairPlay hoặc PlayReady.

Chỉ nghiên cứu các chức năng này như hướng phát triển tương lai.

## 18. Quy tắc làm việc dành cho Codex

1. Kiểm tra repository hiện tại trước khi tạo file.
2. Đọc README và các hình ảnh tham chiếu.
3. Không ghi đè hoặc phá hủy mã nguồn hiện có một cách tùy tiện.
4. Tạo AGENTS.md để duy trì quy tắc phát triển xuyên suốt.
5. Tạo IMPLEMENTATION_PLAN.md chứa checklist theo từng Phase.
6. Tạo ARCHITECTURE.md mô tả kiến trúc và luồng hoạt động.
7. Tạo SECURITY.md mô tả threat model và giới hạn bảo mật.
8. Triển khai từng Phase có thể chạy độc lập.
9. Sau mỗi Phase, chạy lint, typecheck, build và các test tương ứng.
10. Nếu phát hiện lỗi, xác định nguyên nhân và sửa trước khi mở rộng.
11. Không sử dụng mock data để giả vờ Backend đã hoạt động.
12. Không đánh dấu hoàn thành nếu chức năng chưa được kiểm thử.
13. Không hardcode thông tin nhạy cảm.
14. Tạo .env.example đầy đủ.
15. Ghi lại các quyết định kỹ thuật quan trọng.
16. Không tự ý thay đổi phạm vi nghiệp vụ cốt lõi.
17. Nếu một tính năng nâng cao gây cản trở DRM, ưu tiên hoàn thiện DRM trước.
18. Không tuyên bố ClearKey chống sao chép tuyệt đối.
19. Ghi rõ tính năng nào hoàn thành, tính năng nào chỉ mô phỏng và tính năng nào chưa triển khai.
20. Không chỉ giải thích hoặc đưa ra code mẫu. Hãy thực sự tạo và chỉnh sửa mã nguồn trong repository.

## 19. Tiêu chí hoàn thành MVP

Chỉ được coi MVP hoàn thành khi có thể thực hiện toàn bộ quy trình:

Admin đăng nhập → Tạo bộ phim → Upload các tập → FFmpeg xử lý → Shaka Packager mã hóa → Publish → User đăng ký → User chọn phim → Gửi yêu cầu hoặc kích hoạt QR → Backend cấp quyền → User chọn tập → License Service xác thực → Shaka Player phát video mã hóa → Watermark xuất hiện → Admin theo dõi phiên xem → Admin thu hồi quyền → Backend từ chối yêu cầu cấp khóa mới.

Hệ thống cần có tài khoản demo Admin, User và video mẫu hợp pháp để kiểm thử.

## 20. Yêu cầu bắt đầu

Bây giờ hãy:

1. Kiểm tra repository và môi trường phát triển.
2. Phân tích các mockup giao diện.
3. Xây dựng Design System và quy chuẩn thương hiệu ComNgon.
4. Tạo tài liệu kiến trúc.
5. Tạo kế hoạch triển khai.
6. Khởi tạo cấu trúc dự án.
7. Bắt đầu Phase 0 — DRM Proof of Concept.
8. Chạy kiểm thử thực tế.
9. Báo cáo những gì đã hoàn thành, những lỗi còn tồn tại và các bước tiếp theo.

Tiếp tục triển khai theo các Phase sau khi các điều kiện kiểm thử của Phase trước đã đạt.

Hãy xây dựng ComNgon như một dự án Software Engineering và Cybersecurity nghiêm túc, không phải một website xem phim chỉ có giao diện đẹp.