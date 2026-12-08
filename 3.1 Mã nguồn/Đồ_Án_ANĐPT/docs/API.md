# ComNgon REST API

Advanced Security: [hướng dẫn endpoint và module](security/ADVANCED_GUIDE.md), [schema nhập báo cáo](security/REPORT_FORMAT.md). Toàn bộ `/admin/security/*` yêu cầu role ADMIN và phiên hợp lệ; các mutation tiếp tục bắt buộc Origin + CSRF.

| Nhóm                | Endpoint bổ sung                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MFA / thiết bị User | GET `/auth/devices`, POST `/auth/devices/revoke`, `/auth/mfa/enroll`, `/auth/mfa/confirm`                                                                   |
| IAM Admin           | GET `/admin/security/identity`; POST `policy`, `roles/:userId`, `sessions/:id/revoke`, `devices/:id/revoke` dưới cùng prefix                                |
| Tracing             | GET `/admin/security/tracing?q=`; POST `fingerprints`, `fingerprints/:id/revoke`, `investigations`, `investigations/:id/upload`, `investigations/:id/close` |
| Watermark           | GET/POST `/admin/security/watermarks`                                                                                                                       |
| Assessment          | GET `/admin/security/assessment`; POST `assessment/import`, `vulnerabilities/:id`                                                                           |
| Monitoring          | GET `/admin/security/monitoring`; POST `events/:id/acknowledge`                                                                                             |

Prefix `/api/v1`. OpenAPI tại `/api/docs`, JSON `/api/docs-json`. Thành công POST mặc định 201, GET 200; lỗi `{statusCode?, message}`. Cookie `cn_session` HttpOnly. Client gọi `/auth/me` để lấy CSRF; gửi `X-CSRF-Token` cho mọi mutation sau login. Origin bắt buộc nằm trong allowlist. Không lưu secret vào localStorage.

## Authentication

| Method / path              | Body / nghiệp vụ                                            |
| -------------------------- | ----------------------------------------------------------- |
| POST /auth/register        | `{email,password,name}`; role luôn USER                     |
| POST /auth/login           | `{email,password}`; trả user, csrf, mfaRequired             |
| POST /auth/mfa             | `{code}` 6 số; chỉ phiên đăng nhập hiện tại được xác thực   |
| GET /auth/me               | user công khai, csrf, trạng thái MFA                        |
| POST /auth/logout          | thu hồi login session và phiên phát                         |
| GET /auth/sessions         | danh sách phiên của chính user                              |
| POST /auth/sessions/revoke | `{id}`                                                      |
| POST /auth/profile         | `{name}`                                                    |
| POST /auth/forgot          | `{email}`; thông báo không tiết lộ tồn tại account          |
| POST /auth/reset           | `{token,password}`; token một lần 15 phút, thu hồi sessions |

## User

| Method / path                 | Nội dung                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------ |
| GET /movies                   | `q`, `genre`, `kind`, `page`, `limit` (≤100), `sort`; chỉ published/nondeleted |
| GET /movies/:id               | metadata, tập published, access state, hạn quyền                               |
| GET /genres                   | thể loại                                                                       |
| GET /library                  | catalog với entitlement/favorite theo user                                     |
| POST /favorites/:id           | toggle yêu thích                                                               |
| GET /history                  | tiến độ theo tập, tối đa 100 gần nhất                                          |
| GET /notifications            | thông báo của user                                                             |
| POST /notifications/read      | đánh dấu đã đọc                                                                |
| GET /access-requests          | yêu cầu của user                                                               |
| POST /access-requests         | `{movieId}`; một request pending mỗi cặp                                       |
| POST /activation-codes/redeem | `{code}`; atomic claim/redemption/entitlement/audit                            |

## Playback & license

POST `/playback`: `{episodeId, preview?:boolean}`. Preview chỉ dành cho ADMIN. Trả `id`, `watermark`, `manifest`, `license`, `mediaToken`, `mediaExpiresAt`.

GET `/media/:session/:file`: yêu cầu cookie + `X-Media-Token`; hoặc token query nếu client cần. Không chứa DRM key trong URL. Chỉ cho filename MPD/init/segment của đúng asset. Hỗ trợ Range một khoảng; invalid range trả 416.

POST `/drm/clearkey/license`: thêm `X-Playback-Session` và CSRF. Body chuẩn EME:

```json
{ "kids": ["base64url-16-byte-kid"], "type": "temporary" }
```

Response JWK `keys:[{kty:"oct",kid,k}]`, `type:"temporary"`. Mọi KID phải thuộc tập của phiên. Header no-store. Không có endpoint public liệt kê khóa.

POST `/playback/:id/heartbeat`: `{position,duration}`, seconds; kiểm tra quyền hiện tại, lưu history và cấp media token TTL mới. POST `/playback/:id/close`: thu hồi phiên của chính user.

## Admin (role ADMIN, phiên hợp lệ và CSRF cho mutation)

Trang kiểm chứng DRM sử dụng GET `/admin/drm/dossier/:episodeId`, POST `/admin/drm/proof` với `{episodeId}`, POST `/admin/drm/lab` để tạo phiên USER riêng và POST `/admin/drm/lab/:id` với `{action}` (`grant`, `revoke`, `deny-license`, `allow-license`, `close`). Phiên thử chỉ gọi playback/media/license bằng `X-DRM-Lab`, CSRF riêng; không có quyền gọi Admin API. Xem [quy trình DRM](DRM_WORKFLOW.md).

Upload ảnh: POST `/admin/artwork` nhận multipart field `image`, JPEG/PNG/WebP tối đa 5 MB, trả URL ảnh WebP. Ảnh hiển thị được phục vụ công khai, video gốc vẫn riêng tư.

| Path                                | Phương thức                                                      |
| ----------------------------------- | ---------------------------------------------------------------- |
| /admin/dashboard                    | GET metrics, 7 ngày lượt xem, jobs, requests, audit              |
| /admin/movies                       | GET list, POST tạo metadata                                      |
| /admin/movies/:id                   | POST sửa metadata                                                |
| /admin/movies/:id/delete            | POST xóa mềm                                                     |
| /admin/movies/:id/publish           | POST `{published}`; chỉ cho publish khi mọi asset ready+verified |
| /admin/movies/:id/seasons           | POST `{number,title}`                                            |
| /admin/movies/:id/episodes          | POST `{seasonId,number,title}`                                   |
| /admin/episodes/:id/upload          | POST multipart field `video`, ≤500 MB                            |
| /admin/processing-jobs              | GET jobs                                                         |
| /admin/processing-jobs/:id/retry    | POST chỉ job FAILED, chưa publish                                |
| /admin/assets/:id/verify            | POST sau preview license thành công                              |
| /admin/access-requests              | GET, có query `status`                                           |
| /admin/access-requests/review       | POST `{ids,approved,days,reason}`; bulk tối đa 50                |
| /admin/activation-codes             | GET metadata/redemption, POST tạo mã/QR một lần hiển thị         |
| /admin/activation-codes/:id/disable | POST vô hiệu hóa mã                                              |
| /admin/entitlements                 | GET, POST `{userId,movieId,days}` cấp/gia hạn                    |
| /admin/entitlements/:id/revoke      | POST thu hồi quyền và sessions tương ứng                         |
| /admin/users                        | GET tài khoản không có hash/secret                               |
| /admin/users/:id/block              | POST `{blocked}`                                                 |
| /admin/users/:id/revoke-sessions    | POST thu hồi login và playback                                   |
| /admin/drm                          | GET KID/version/status và license logs; không raw/encrypted key  |
| /admin/audit-logs                   | GET, `q` tìm watermark/action/target                             |

Mã mới: `{movieId,maxUses:1,codeHours:24,entitlementDays:7,targetUserId?:uuid}`. Mã chứa 24 byte random (192-bit); database chỉ giữ SHA-256 và hint 6 ký tự. Hạn mã và hạn entitlement độc lập.

Các danh sách Admin được giới hạn 200 bản ghi, logs 100–200, phù hợp quy mô demo. Server pagination hoàn chỉnh cho toàn bộ Admin và export logs là phần mở rộng; catalog đã có pagination/filter/sort. Không tuyên bố danh sách bounded là toàn bộ lịch sử không giới hạn.
