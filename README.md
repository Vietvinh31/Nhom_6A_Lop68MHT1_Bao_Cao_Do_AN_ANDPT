[Uploading README.md…]()
# HƯỚNG DẪN CÀI ĐẶT VÀ SỬ DỤNG COMNGON

Tài liệu đi kèm mã nguồn đồ án, hướng dẫn người nhận cài đặt môi trường, khởi chạy và sử dụng hệ thống trên Windows. Hướng dẫn được đối chiếu với mã nguồn ngày 07/12/2026.

## 1. Tổng quan và yêu cầu môi trường

ComNgon gồm cổng người xem, cổng quản trị, API NestJS, worker xử lý video và PostgreSQL. Hai giao diện dùng Next.js; dữ liệu được quản lý qua Prisma. Video có thể dùng DRM ClearKey hoặc không mã hóa, tùy lựa chọn khi tạo phim.

| Thành phần | Yêu cầu / mục đích |
| --- | --- |
| Hệ điều hành | Windows 64-bit; script tải Packager dành cho Windows x64 |
| Node.js và npm | Node.js 22 trở lên; máy phát triển đang dùng Node.js 24 |
| FFmpeg và ffprobe | Chuyển mã, tạo ảnh/clip giới thiệu và kiểm tra video |
| Shaka Packager | Đóng gói DASH, mã hóa CENC; script tải vào `.tools/packager.exe` |
| Trình duyệt | Chrome hoặc Edge, truy cập bằng `localhost` để kiểm thử phát video |
| Git | Cần nếu tải/cập nhật mã nguồn bằng Git; không cần nếu nhận file ZIP |
| Python 3.12 | Chỉ cần cho thí nghiệm watermark/fingerprint trong Security Center |
| Internet | Cần khi cài thư viện, tải công cụ và trình duyệt kiểm thử |

Không cần cài riêng PostgreSQL hoặc Docker cho quy trình local dưới đây. Dự án sử dụng PostgreSQL nhúng, lưu trong thư mục dự án. Máy cần đủ dung lượng cho thư viện, video gốc, bản xử lý và file tạm; dung lượng tăng theo video được tải lên.

## 2. Nếu máy đã cài và có dữ liệu

Không thực hiện lại quy trình cài mới hoặc tạo lại `.env`.

1. Mở thư mục dự án, ví dụ `D:\Đồ_Án_ANĐPT`.
2. Nhấp đúp `START_COMNGON.cmd`.
3. Giữ cửa sổ lệnh mở, chờ thông báo **ComNgon ready**.
4. Mở các địa chỉ:

| Chức năng | Địa chỉ |
| --- | --- |
| Người xem | http://localhost:3000 |
| Quản trị | http://localhost:3001 |
| Tài liệu API | http://localhost:4000/api/docs |

Máy demo của chủ dự án dùng User `user1 / 123456`, Admin `admin / 123456`. **Các tài khoản ngắn này không phải mặc định trên máy cài mới từ GitHub.** Xem mục 4 để xác định tài khoản trên máy nhận bài.

Nếu giao diện chưa cập nhật, nhấn `Ctrl + F5`. Khi kết thúc, nhấn `Ctrl + C` tại cửa sổ chạy và chờ dịch vụ dừng. Launcher chỉ dừng những tiến trình do chính cửa sổ đó khởi tạo; nếu đã mở nhiều launcher, cần dừng cả cửa sổ khởi tạo dịch vụ trước đó.

## 3. Cài mới từ mã nguồn

Các lệnh dưới đây chạy trong **PowerShell**, tại thư mục có `package.json`. Sau mỗi bước, kiểm tra không có lỗi rồi mới tiếp tục.

### Bước 1 — Nhận mã nguồn

Nếu dùng Git:

```powershell
git clone https://github.com/Vietvinh31/ComNgon-DRM-Web-Phim.git
cd .\ComNgon-DRM-Web-Phim
```

Nếu nhận ZIP: giải nén, mở thư mục chứa `package.json`, rồi mở PowerShell tại đó. Đường dẫn `D:\Đồ_Án_ANĐPT` chỉ là ví dụ trên máy phát triển; máy nhận bài có thể dùng thư mục khác.

### Bước 2 — Kiểm tra công cụ

Cài Node.js kèm npm và FFmpeg trước, sau đó mở lại PowerShell. Kiểm tra:

```powershell
node --version
npm.cmd --version
ffmpeg -version
ffprobe -version
```

Nếu lệnh không được nhận diện, kiểm tra PATH và mở terminal mới. Cả `ffmpeg` và `ffprobe` phải chạy được. Các lệnh npm dùng `npm.cmd` để tránh lỗi PowerShell chặn script `npm.ps1`.

### Bước 3 — Cài thư viện và tạo cấu hình

Đặt thư mục tạm và cache của các lệnh tiếp theo trong dự án:

```powershell
New-Item -ItemType Directory -Force .runtime\tmp | Out-Null
$env:TEMP = Join-Path (Get-Location) '.runtime\tmp'
$env:TMP = $env:TEMP
$env:TMPDIR = $env:TEMP
$env:npm_config_cache = Join-Path (Get-Location) '.runtime\npm-cache'

npm.cmd ci
powershell -ExecutionPolicy Bypass -File .\scripts\install-tools.ps1
node scripts/setup.mjs
npm.cmd run db:generate
```

Các lệnh lần lượt cài đúng thư viện trong lockfile, tải Packager, tạo `.env` với khóa/mật khẩu riêng và sinh Prisma Client. `setup.mjs` giữ nguyên `.env` nếu file đã tồn tại. Không tự thay khóa trong file này khi đã có dữ liệu video mã hóa.

Cấu hình local mặc định dùng:

- `STORAGE_DRIVER=local`, `QUEUE_DRIVER=database`.
- PostgreSQL ở `127.0.0.1:54329`, database/user là `comngon`.
- `FFMPEG_PATH=ffmpeg`, `FFPROBE_PATH=ffprobe`.
- `PACKAGER_PATH=.tools/packager.exe`.

Nếu công cụ không nằm trong PATH, sửa đường dẫn tương ứng trong `.env`. Không gửi nội dung `.env` lên GitHub hoặc đưa khóa/mật khẩu vào báo cáo.

### Bước 4 — Khởi chạy hệ thống

Trong cửa sổ PowerShell thứ nhất:

```powershell
.\START_COMNGON.cmd
```

Launcher chuẩn bị PostgreSQL local, áp dụng migration rồi chạy API, worker và hai giao diện. Chờ **ComNgon ready** và giữ cửa sổ này mở. Nếu bước migration thất bại, xử lý lỗi trước; không dùng lệnh reset database để thử sửa.

Có thể chạy thay thế từ thư mục dự án:

```powershell
node scripts/dev.mjs
```

### Bước 5 — Tạo tài khoản và dữ liệu mẫu lần đầu

Mở PowerShell thứ hai tại cùng thư mục, trong khi cửa sổ thứ nhất vẫn chạy:

```powershell
npm.cmd run seed
npm.cmd run demo:video
npm.cmd run demo:prepare
npm.cmd run demo:access
```

- `seed`: tạo tài khoản ban đầu và danh mục minh họa.
- `demo:video`: tạo clip thử nghiệm 12 giây.
- `demo:prepare`: xử lý video mẫu, kiểm tra license và phát hành các phim demo. Chờ lệnh hoàn tất; bước này có thể mất thời gian.
- `demo:access`: ghi thông tin đăng nhập vào `.runtime/DEMO_ACCESS.md`.

Dữ liệu mẫu phục vụ trình diễn đồ án, không phải phim thương mại. Người xem không tự có quyền xem chỉ vì đã đăng ký. Các lệnh chuẩn bị demo không cần chạy lại mỗi lần mở web.

### Bước 6 — Kiểm tra cài đặt

1. Mở http://localhost:3000 và kiểm tra danh mục phim.
2. Đăng nhập Admin ở http://localhost:3001.
3. Kiểm tra http://localhost:4000/api/v1/health và http://localhost:4001 có phản hồi.
4. Nếu trang trống sau khi chuẩn bị demo, tải lại trang và xem log trong cửa sổ chạy.

### Tùy chọn — Môi trường nghiên cứu Python

Chỉ cần bước này khi dùng thí nghiệm watermark/fingerprint. Tạo môi trường riêng trong dự án:

```powershell
py -3.12 -m venv .runtime\python
.\.runtime\python\Scripts\python.exe -m pip install -r research\requirements.txt
```

Sửa dòng sau trong `.env`, rồi khởi động lại dịch vụ:

```dotenv
PYTHON_PATH=.runtime/python/Scripts/python.exe
```

Nếu không có lệnh `py`, dùng đường dẫn đến Python 3.12 đã cài để tạo môi trường. Thiếu Python không ngăn sử dụng các luồng quản lý phim/phát video thông thường, nhưng các thí nghiệm phụ thuộc Python sẽ không chạy được.

## 4. Tài khoản đăng nhập

| Trường hợp | Tài khoản và mật khẩu |
| --- | --- |
| Máy demo hiện tại | User `user1 / 123456`; Admin `admin / 123456` |
| Cài mới | Xem `.runtime/DEMO_ACCESS.md` sau khi chạy `demo:access` |
| Đối chiếu cấu hình seed | `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_USER_EMAIL`, `SEED_USER_PASSWORD` trong `.env` |

Máy cài mới sinh mật khẩu ngẫu nhiên; `DEMO_SIMPLE_LOGIN=false` mặc định nên đăng nhập bằng email. Tài khoản thực nằm trong database: đổi biến seed trong `.env` không tự đổi mật khẩu của tài khoản đã có.

**Admin hiện đăng nhập bằng tài khoản và mật khẩu, không yêu cầu Google Authenticator.** User đã tự bật xác thực hai bước vẫn phải nhập mã theo cấu hình tài khoản.

User và Admin dùng cookie riêng, có thể mở trong cùng trình duyệt. Đăng ký User mới yêu cầu mật khẩu ít nhất 10 ký tự. Mật khẩu demo ngắn chỉ dùng trong môi trường local.

## 5. Hướng dẫn sử dụng Admin

### 5.1. Thêm phim, ảnh và video

1. Vào **Quản lý phim → Thêm phim**.
2. Nhập tên, loại phim, năm, thể loại và nội dung giới thiệu. Slug tự tạo từ tên nếu để trống trong **Thông tin bổ sung**.
3. Phần **Ảnh hiển thị** mặc định lấy ảnh từ video. Muốn ảnh riêng, bật **Dùng ảnh riêng**, kéo-thả hoặc chọn file từ máy cho poster dọc và banner ngang. Nhận JPG/PNG/WebP tĩnh, tối đa **5 MB/ảnh**; có xem trước, thay và bỏ ảnh. Ảnh được tải lên khi lưu phim.
4. Chọn **Có DRM** hoặc **Không DRM**, rồi lưu phim.
5. Mở **Các tập & upload**, tạo tập trong mùa tương ứng và tải video MP4/MOV/WebM, tối đa **500 MB/file**.
6. Theo dõi **Xử lý video** đến khi hoàn tất. Upload 100% chỉ là gửi xong file, chưa có nghĩa video đã sẵn sàng.
7. Mở **Preview**, kiểm tra phát được, bấm **Xác nhận đạt kiểm tra**, rồi **Phát hành**.
8. Cấp quyền xem cho User để kiểm thử bản đầy đủ.

| Chế độ | Hành vi |
| --- | --- |
| Có DRM | Đóng gói DASH, mã hóa CENC; Shaka Player nhận license ClearKey để giải mã |
| Không DRM | DASH không mã hóa, không tạo khóa và không gọi license; dùng làm bản đối chứng |

Cả hai chế độ vẫn kiểm tra đăng nhập và quyền xem. Sau khi đã có video, không đổi chế độ DRM của phim; muốn so sánh, tạo hai phim riêng và tải cùng clip vào mỗi phim. ClearKey là bảo vệ phục vụ giáo dục, không phải DRM thương mại hoặc cam kết chống sao chép tuyệt đối.

Worker tạo clip giới thiệu tối đa 8 giây không tiếng và ảnh từ video. Sau khi kiểm tra/phát hành, phim mới đủ điều kiện được ưu tiên trên banner; trang chủ cập nhật khi mở lại tab hoặc khoảng 30 giây khi tab đang mở. Ảnh riêng được giữ. Clip quảng bá và ảnh là nội dung công khai, khác với bản phim đầy đủ.

### 5.2. Cấp và thu hồi quyền xem

Có thể chọn một trong các cách:

- **Yêu cầu mở khóa:** duyệt yêu cầu User gửi lên.
- **Quyền xem:** cấp quyền trực tiếp theo tài khoản và phim; có thể thu hồi.
- **Mã kích hoạt:** tạo mã/QR và gửi cho người nhận.

Tại **Mã kích hoạt → Tạo mã**, chọn phim, số lượt tối đa, người nhận nếu cần và loại mã:

- **Có thời hạn:** hạn nhập mã và số ngày được xem là hai thời hạn riêng.
- **Vĩnh viễn:** mã không hết hạn và cấp quyền xem không thời hạn cho bộ phim đã chọn, không phải toàn bộ thư viện.

Mỗi tài khoản chỉ nhập một mã một lần, vẫn áp dụng giới hạn lượt dùng. Mã chỉ hiển thị đầy đủ lúc tạo; lưu hoặc tải QR ngay. Vô hiệu hóa mã chỉ ngăn sử dụng tiếp, không hủy quyền đã cấp; muốn hủy quyền, vào **Quyền xem → Thu hồi**.

### 5.3. Kiểm chứng DRM và theo dõi hệ thống

Vào **DRM & License**, chọn tập phim DRM đã xử lý xong để xem thông tin đóng gói và chạy đối chứng không khóa/sai khóa/đúng khóa. Với tập đã phát hành, tạo USER thử nghiệm riêng để thử cấp quyền, từ chối/cho phép license và thu hồi ngay trên Admin. Làm theo [quy trình trình diễn DRM](docs/DRM_WORKFLOW.md). Video không DRM không có khóa/license và không được mô tả là đã mã hóa.

**Nhật ký bảo mật** và **Security Center** cung cấp các chức năng quản lý phiên, thiết bị, theo dõi sự kiện và thí nghiệm mở rộng. Xem [ADVANCED_GUIDE.md](docs/security/ADVANCED_GUIDE.md) cho các module nghiên cứu.

## 6. Hướng dẫn sử dụng cổng người xem

1. Mở http://localhost:3000, đăng nhập hoặc đăng ký tài khoản.
2. Tìm phim, chọn thể loại hoặc mở chi tiết phim.
3. Nếu phim đang khóa, gửi yêu cầu hoặc nhập mã kích hoạt do Admin cấp.
4. Khi có quyền, bấm **Xem ngay** và chọn tập.
5. Dùng **Phim của tôi**, yêu thích, lịch sử và chuông thông báo để theo dõi nội dung.

QR kích hoạt chứa mã cấp quyền xem. Google Authenticator dùng cho xác thực tài khoản; không phải QR thanh toán và không tự mua/mở quyền xem phim. Hai mục này có mục đích khác nhau.

## 7. Dữ liệu lưu ở đâu và cách sao lưu

Các đường dẫn sau tính từ thư mục dự án, với cấu hình lưu trữ local mặc định:

| Vị trí | Nội dung |
| --- | --- |
| `.env` | Cấu hình, mật khẩu dịch vụ, khóa bảo vệ khóa DRM |
| `.runtime/postgres/` | Dữ liệu PostgreSQL: tài khoản, phim, quyền, phiên, đường dẫn file… |
| `.runtime/storage/sources/` | Video gốc đã tải lên |
| `.runtime/storage/encrypted/` | Manifest và segment video mã hóa |
| `.runtime/storage/clear/` | Video DASH không DRM |
| `.runtime/storage/previews/` | Clip giới thiệu, poster và ảnh nền tạo từ video |
| `.runtime/storage/artwork/` | Ảnh riêng tải từ máy, được lưu thành WebP |
| `.runtime/demo/` | Clip mẫu tự tạo |
| `.tools/` | Công cụ chạy trên máy; launcher sao chép Node local khi cần |

Database lưu metadata và đường dẫn; không lưu nguyên file video/ảnh vào bảng. Có thể kết nối database local tại `127.0.0.1:54329`, user/database `comngon`, mật khẩu là `DB_PASSWORD` trong `.env`.

Để sao lưu theo thư mục: dừng tất cả dịch vụ, xác nhận PostgreSQL đã dừng, rồi sao chép `.env` và toàn bộ `.runtime` vào nơi riêng. Không sao chép dữ liệu PostgreSQL đang chạy; không chỉnh trực tiếp file trong `.runtime/postgres`. Giữ đồng bộ database, media và khóa trong `.env`; mất khóa có thể khiến video DRM cũ không giải mã được.

Không đưa `.env`, `.runtime`, `.tools`, `node_modules` hoặc video riêng lên GitHub. Người nhận mã nguồn cài mới sẽ tự tạo môi trường/dữ liệu; nhận mã nguồn không đồng nghĩa nhận database và phim của máy phát triển.

## 8. Cập nhật mã nguồn đã cài

Sao lưu dữ liệu, dừng các dịch vụ trước khi cập nhật. Nếu dùng Git, kiểm tra thay đổi chưa commit trước `git pull` để tránh ghi đè công việc đang làm.

```powershell
git pull
npm.cmd ci
npm.cmd run db:generate
.\START_COMNGON.cmd
```

Giữ nguyên `.env` và `.runtime`. Launcher áp dụng migration còn thiếu khi chạy; không cần seed lại mỗi lần cập nhật. Nếu gặp xung đột Git hoặc migration thất bại, xử lý lỗi cụ thể thay vì xóa database hoặc tạo lại khóa.

## 9. Kiểm tra mã nguồn và kiểm thử

Kiểm tra type, lint, unit test và build (tại thư mục dự án):

```powershell
node scripts/checks.mjs --build
```

Để chạy bộ kiểm thử local, khởi động hệ thống trước, rồi mở terminal thứ hai:

```powershell
node node_modules/@playwright/test/cli.js install chromium
node scripts/test-local.mjs
```

Kiểm thử tạo tài khoản, phim và hoạt động thử trong database đồ án; không chạy trên dữ liệu vận hành thực tế. Báo cáo tổng hợp ở `docs/evidence/full-suite.json`, báo cáo trình duyệt ở `playwright-report/index.html`. Kết quả đã ghi nhận và giới hạn kiểm chứng được trình bày trong [VERIFICATION.md](docs/VERIFICATION.md); kết quả cũ không bảo đảm máy mới đã cài thành công.

## 10. Lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Thiếu `.env` | Với máy mới, chạy `node scripts/setup.mjs`; với máy có dữ liệu, khôi phục cấu hình đúng từ bản sao lưu |
| Không tìm thấy `node`, `npm`, `ffmpeg`, `ffprobe` | Kiểm tra cài đặt/PATH và mở lại terminal; kiểm tra đường dẫn công cụ trong `.env` |
| Thiếu thư viện hoặc Prisma Client | Chạy `npm.cmd ci`, sau đó `npm.cmd run db:generate` |
| Prisma generate báo EPERM/file đang được dùng | Dừng API/worker đang giữ Prisma Client rồi chạy lại |
| Trang không mở | Xem cửa sổ launcher, API health, worker; kiểm tra cổng 3000, 3001, 4000, 4001, 54329 có bị ứng dụng khác dùng |
| Migration lỗi | Giữ dữ liệu, đọc lỗi kết nối/quyền/schema; database cũ tạo bằng `db push` có thể cần baseline, không reset tùy tiện |
| Upload xong nhưng chưa xem được | Chờ xử lý hoàn tất, mở Preview, xác nhận và phát hành; kiểm tra FFmpeg/Packager nếu job FAILED |
| User thấy phim bị khóa | Admin cần cấp quyền, duyệt yêu cầu hoặc tạo mã cho đúng phim |
| Ảnh riêng bị từ chối | Dùng JPG/PNG/WebP tĩnh, tối đa 5 MB và 25 triệu điểm ảnh; đổi file nếu ảnh hỏng |
| Thí nghiệm watermark/fingerprint thất bại | Kiểm tra Python, NumPy/OpenCV và `PYTHON_PATH`, sau đó khởi động lại worker |
| Thay code nhưng vẫn chạy bản cũ | Khởi động lại API/worker; giao diện tải lại bằng `Ctrl + F5` |

Với đường dẫn tiếng Việt, launcher có thể dùng ổ đĩa ảo SUBST trỏ vào chính thư mục dự án để PostgreSQL xử lý đường dẫn. Đây không phải một bản sao database ở nơi khác.

## 11. Tài liệu liên quan

- [Rà soát cuối: mức độ hoàn thiện, kết quả kiểm thử và phần cần chuẩn bị](docs/FINAL_AUDIT.md).
- [Bản đồ tài liệu](docs/INDEX.md).
- [Kịch bản trình diễn](docs/DEMO_GUIDE.md).
- [Hướng dẫn kiểm chứng DRM](docs/security/DRM_DEMO.md).
- [Kết quả kiểm thử](docs/VERIFICATION.md).
- [Yêu cầu gốc được bảo toàn](docs/ORIGINAL_README.md).

Tài liệu này là hướng dẫn cài đặt và sử dụng đi kèm phần mã nguồn/cấu hình của bộ hồ sơ nộp bài; không thay thế báo cáo thuyết minh, slide, video demo hoặc bảng phân công nhóm.

## Trình diễn đề tài DRM

Trong Admin, mở **DRM & License** để theo dõi đóng gói, kiểm chứng mã hóa và thử cấp quyền/license bằng USER riêng. Xem [kịch bản trình diễn DRM](docs/DRM_WORKFLOW.md).
