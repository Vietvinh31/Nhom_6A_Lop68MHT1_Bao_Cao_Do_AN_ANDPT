'use client';
import { ArtworkPicker, ArtworkValue } from './artwork-picker';
import { api } from '../../../packages/ui/api';
import { useState } from 'react';
import { Button } from '../../../packages/ui/button';
import { Localized } from '../../../packages/ui/i18n';
export function MovieForm({
  movie,
  busy,
  onSave,
}: {
  movie?: any;
  busy: boolean;
  onSave: (body: any) => Promise<void>;
}) {
  const [drm, setDrm] = useState(movie?.drmEnabled !== false);
  const [customArt, setCustomArt] = useState(
    !!movie && (!movie.poster.startsWith('/art/') || !movie.backdrop.startsWith('/art/')),
  );
  const [poster, setPoster] = useState<ArtworkValue>({
    url: movie?.poster?.startsWith('/art/') ? '' : movie?.poster || '',
  });
  const [backdrop, setBackdrop] = useState<ArtworkValue>({
    url: movie?.backdrop?.startsWith('/art/') ? '' : movie?.backdrop || '',
  });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');
  async function persist(value: ArtworkValue, setValue: (v: ArtworkValue) => void) {
    if (!value.file) return value.url || '/art/mountain.jpg';
    const body = new FormData();
    body.append('image', value.file);
    const result = await api('/admin/artwork', body);
    setValue({ url: result.url });
    return result.url;
  }
  const locked = movie?.episodes?.some((e: any) => e.asset);
  return (
    <Localized>
      <form
        className="movie-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          if (uploading || busy) return;
          const f = Object.fromEntries(new FormData(e.currentTarget));
          setUploading(true);
          setUploadError('');
          try {
            const posterUrl = customArt ? await persist(poster, setPoster) : '/art/mountain.jpg';
            const backdropUrl = customArt
              ? await persist(backdrop, setBackdrop)
              : '/art/mountain.jpg';
            const slug = String(f.slug || f.title)
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .replace(/[đĐ]/g, 'd')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '');
            await onSave({
              ...f,
              slug,
              drmEnabled: drm,
              year: Number(f.year),
              featured: f.featured === 'on',
              genres: String(f.genres)
                .split(',')
                .map((x) => x.trim())
                .filter(Boolean),
              poster: posterUrl,
              backdrop: backdropUrl,
            });
          } catch (error: any) {
            setUploadError(error.message || 'Không thể tải ảnh. Hãy thử lại.');
          } finally {
            setUploading(false);
          }
        }}
      >
        <p className="muted">
          Tạo thông tin phim trước, sau đó thêm tập và tải video lên. Phim chỉ hiển thị với người
          xem khi bạn phát hành.
        </p>
        <fieldset>
          <legend>1. Thông tin phim</legend>
          <div className="form-grid">
            <label>
              Tên phim
              <input
                name="title"
                defaultValue={movie?.title}
                required
                minLength={2}
                maxLength={160}
                placeholder="Ví dụ: Hành trình bình minh"
              />
            </label>
            <label>
              Loại phim
              <select name="kind" defaultValue={movie?.kind || 'MOVIE'}>
                <option value="MOVIE">Phim lẻ</option>
                <option value="SERIES">Phim bộ</option>
              </select>
            </label>
            <label>
              Năm phát hành
              <input
                name="year"
                type="number"
                min={1900}
                max={2100}
                defaultValue={movie?.year || new Date().getFullYear()}
                required
              />
            </label>
            <label>
              Quốc gia
              <input name="country" defaultValue={movie?.country || 'Việt Nam'} required />
            </label>
            <label>
              Thể loại
              <input
                name="genres"
                defaultValue={
                  movie?.genres?.map((g: any) => g.genre.name).join(', ') || 'Phiêu lưu'
                }
                placeholder="Phiêu lưu, Gia đình"
              />
            </label>
            <label>
              Diễn viên (không bắt buộc)
              <input name="cast" defaultValue={movie?.cast} />
            </label>
          </div>
          <label>
            Nội dung giới thiệu
            <textarea
              name="description"
              defaultValue={movie?.description}
              required
              minLength={10}
              maxLength={5000}
              rows={3}
              placeholder="Giới thiệu ngắn về bộ phim (ít nhất 10 ký tự)."
            />
          </label>
          <details>
            <summary>Thông tin bổ sung</summary>
            <div className="form-grid">
              <label>
                Tên gốc
                <input name="originalTitle" defaultValue={movie?.originalTitle} />
              </label>
              <label>
                Đường dẫn phim (slug)
                <input
                  name="slug"
                  defaultValue={movie?.slug}
                  placeholder="Để trống để tạo từ tên phim"
                  pattern="[a-z0-9-]+"
                />
              </label>
            </div>
          </details>
        </fieldset>
        <fieldset>
          <legend>2. Ảnh hiển thị</legend>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={customArt}
              onChange={(e) => setCustomArt(e.target.checked)}
            />{' '}
            Dùng ảnh riêng
          </label>
          {customArt ? (
            <>
              <div className="artwork-grid">
                <ArtworkPicker
                  label="Ảnh bìa dọc (poster)"
                  shape="poster"
                  value={poster}
                  onChange={setPoster}
                  disabled={busy || uploading}
                />
                <ArtworkPicker
                  label="Ảnh nền ngang (banner)"
                  shape="backdrop"
                  value={backdrop}
                  onChange={setBackdrop}
                  disabled={busy || uploading}
                />
              </div>
              <p className="muted">
                JPG, PNG hoặc WebP · tối đa 5 MB mỗi ảnh. Ảnh được lưu khi bạn lưu phim. Ô để trống
                sẽ tự lấy ảnh từ video.
              </p>
            </>
          ) : (
            <p className="movie-form-note">
              Tự lấy ảnh bìa và ảnh nền từ video sau khi xử lý. Trước khi có video, hệ thống dùng
              ảnh tạm. Bạn không cần nhập đường dẫn ảnh.
            </p>
          )}
          {uploadError && (
            <p className="error" role="alert">
              {uploadError}
            </p>
          )}
        </fieldset>
        <fieldset>
          <legend>3. Bảo vệ video</legend>
          <div className="protection-options">
            <label className={drm ? 'selected' : ''}>
              <input
                type="radio"
                name="protectionChoice"
                value="drm"
                checked={drm}
                disabled={locked}
                onChange={() => setDrm(true)}
              />
              <span>
                <b>Có DRM · ClearKey</b>
                <small>Mã hóa video. Trình phát phải nhận license hợp lệ để giải mã.</small>
              </span>
            </label>
            <label className={!drm ? 'selected' : ''}>
              <input
                type="radio"
                name="protectionChoice"
                value="clear"
                checked={!drm}
                disabled={locked}
                onChange={() => setDrm(false)}
              />
              <span>
                <b>Không DRM</b>
                <small>Video không mã hóa, không yêu cầu license. Phù hợp làm bản đối chứng.</small>
              </span>
            </label>
          </div>
          <p className="movie-form-note">
            Cả hai chế độ vẫn kiểm tra tài khoản và quyền xem. ClearKey là bảo vệ phục vụ đồ án,
            không phải DRM thương mại.
          </p>
          {locked && (
            <p className="muted">
              Đã có video: chế độ được giữ cố định. Tạo phim mới nếu muốn dùng chế độ khác.
            </p>
          )}
        </fieldset>
        <label className="checkbox-label">
          <input name="featured" type="checkbox" defaultChecked={movie?.featured} /> Đưa vào danh
          sách phim nổi bật
        </label>
        <Button disabled={busy || uploading}>
          {uploading
            ? 'Đang lưu ảnh và phim…'
            : busy
              ? 'Đang lưu…'
              : movie
                ? 'Lưu thay đổi'
                : 'Tạo phim'}
        </Button>
      </form>
    </Localized>
  );
}
