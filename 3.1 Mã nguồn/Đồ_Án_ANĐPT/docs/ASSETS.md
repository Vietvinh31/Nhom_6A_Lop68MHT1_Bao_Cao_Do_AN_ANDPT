# Tài sản hình ảnh, font và video

## Video

`.runtime/demo/comngon-12s.mp4` được tự tạo bằng FFmpeg `testsrc2` và sine wave. Không dùng trích đoạn phim có bản quyền. Clip 12 giây, 1280×720, 24 fps, H.264/AAC. Chín bộ phim chỉ là metadata minh họa do dự án tạo; không giả nhận có quyền phân phối phim thương mại.

## Ảnh

Ảnh phong cảnh từ Unsplash, lưu cục bộ ở `apps/*/public/art` để chạy không phụ thuộc mạng. Chỉ dùng minh họa, không tuyên bố đây là poster thật của phim. Các bản gốc:

| File         | URL nguồn                                                    |
| ------------ | ------------------------------------------------------------ |
| mountain.jpg | https://images.unsplash.com/photo-1464822759023-fed622ff2c3b |
| forest.jpg   | https://images.unsplash.com/photo-1448375240586-882707db888b |
| city.jpg     | https://images.unsplash.com/photo-1519608487953-e999c86e7455 |
| ocean.jpg    | https://images.unsplash.com/photo-1518837695005-2083093ee35b |
| autumn.jpg   | https://images.unsplash.com/photo-1473448912268-2022ce9509d8 |
| stars.jpg    | https://images.unsplash.com/photo-1419242902214-272b3f66ee7a |

Điều kiện ảnh: https://unsplash.com/license. Không dùng tên diễn viên hoặc bộ phim thực để đánh lừa người xem.

## Font và icon

- Be Vietnam Pro, Lora từ Google Fonts, vendored cục bộ, SIL Open Font License. Giấy phép trong `docs/licenses/`.
- Lucide React theo ISC License của package.
- SVG ComNgon tự xây dựng bằng mã, dùng chung `packages/ui/brand.tsx`; icon/favicon tại `apps/*/public/brand`.
- Button/Dialog dùng các thư viện Radix/class-variance-authority theo mẫu cấu trúc shadcn, không cần dịch vụ bên ngoài.

Ba ảnh đính kèm của người dùng là tham chiếu bố cục/màu sắc; không được dùng như screenshot UI giả hoặc cắt thành trang web tĩnh.
