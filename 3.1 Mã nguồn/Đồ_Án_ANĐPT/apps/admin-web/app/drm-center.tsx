'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  LockKeyhole,
  KeyRound,
  Play,
  FlaskConical,
  ArrowRight,
  FileVideo,
} from 'lucide-react';
import { Button } from '../../../packages/ui/button';
import { date, labels } from '../../../packages/ui/api';
import { DrmWorkflow } from './drm-workflow';

export type DrmAsset = {
  id: string;
  kid: string;
  version: number;
  createdAt: string;
  asset: {
    status: string;
    verifiedAt: string | null;
    duration: number | null;
    episode: {
      id: string;
      title: string;
      movie: { title: string; demo: boolean; deletedAt: string | null };
    };
  };
};
type LicenseLog = {
  id: string;
  createdAt: string;
  playbackId: string | null;
  success: boolean;
  reason: string;
};

export function DrmCenter({
  data,
  search,
  onPreview,
}: {
  data: { keys: DrmAsset[]; logs: LicenseLog[] };
  search: string;
  onPreview: (episode: { episodeId: string; title: string }) => void;
}) {
  const [filter, setFilter] = useState('all');
  const [assetLimit, setAssetLimit] = useState(8);
  const [logLimit, setLogLimit] = useState(8);
  const assets = data.keys.filter((key) => !key.asset.episode.movie.deletedAt);
  const ready = assets.filter((key) => key.asset.status === 'READY');
  const allowed = data.logs.filter((log) => log.success).length;
  const visible = assets.filter((key) => {
    const episode = key.asset.episode;
    return (
      (filter === 'all' ||
        (filter === 'ready' ? key.asset.status === 'READY' : key.asset.status !== 'READY')) &&
      `${episode.movie.title} ${episode.title} ${key.kid}`
        .toLocaleLowerCase('vi')
        .includes(search.trim().toLocaleLowerCase('vi'))
    );
  });
  return (
    <div className="drm-center">
      <DrmWorkflow assets={data.keys} />
      <details className="panel" open={search.trim() ? true : undefined}>
        <summary>Tra cứu nâng cao: kho DRM, số liệu và nhật ký license</summary>
        <section className="drm-intro panel">
          <div className="drm-intro-icon">
            <ShieldCheck size={30} />
          </div>
          <div>
            <span className="drm-eyebrow">BẢO VỆ NỘI DUNG · CLEARKEY DEMO</span>
            <h2>Video được mã hóa. Quyền xem được kiểm tra.</h2>
            <p>
              File video trong kho được mã hóa bằng AES-128 CENC. Trình phát cần license hợp lệ để
              giải mã và phát nội dung.
            </p>
            <a href="#drm-proof">
              <FlaskConical size={16} /> Kiểm chứng với video thật <ArrowRight size={16} />
            </a>
          </div>
        </section>

        <div className="drm-metrics" aria-label="Tóm tắt dữ liệu DRM">
          <div>
            <FileVideo size={22} />
            <strong>
              {ready.length}
              <small>Video sẵn sàng</small>
            </strong>
            <span>Trong {assets.length} tài sản còn hoạt động được tải</span>
          </div>
          <div>
            <ShieldCheck size={22} />
            <strong>
              {ready.filter((key) => key.asset.verifiedAt).length}
              <small>Đã duyệt phát thử</small>
            </strong>
            <span>Admin đã xác nhận phát thử; khác phép thử 3 bước</span>
          </div>
          <div>
            <KeyRound size={22} />
            <strong>
              {allowed}
              <small>License được cấp</small>
            </strong>
            <span>Trong {data.logs.length} yêu cầu gần nhất được tải</span>
          </div>
          <div>
            <LockKeyhole size={22} />
            <strong>
              {data.logs.length - allowed}
              <small>License bị từ chối</small>
            </strong>
            <span>Yêu cầu không vượt qua kiểm tra cấp phép</span>
          </div>
        </div>
        <p className="drm-data-note">
          Số liệu từ cơ sở dữ liệu, có thể gồm hoạt động kiểm thử. Tải tối đa 200 tài sản và 100 yêu
          cầu license; không phải thống kê toàn hệ thống.
        </p>

        <section className="panel drm-flow" aria-labelledby="drm-flow-title">
          <div className="drm-section-heading">
            <span className="drm-step">01</span>
            <div>
              <h2 id="drm-flow-title">DRM hoạt động ở đâu?</h2>
              <p>Từ file tải lên đến phiên xem trên trình duyệt.</p>
            </div>
          </div>
          <ol>
            <li>
              <span>1</span>
              <h3>Mã hóa video</h3>
              <p>
                Worker chuyển mã và đóng gói DASH. Các đoạn video được mã hóa AES-128 CENC trước khi
                phát hành.
              </p>
              <Link href="/processing">
                Xem xử lý video <ArrowRight size={14} />
              </Link>
            </li>
            <li>
              <span>2</span>
              <h3>Bảo vệ khóa</h3>
              <p>
                Khóa giải mã lưu trên máy chủ được bọc bằng AES-256-GCM. KID chỉ là mã định danh,
                không phải khóa bí mật.
              </p>
            </li>
            <li>
              <span>3</span>
              <h3>Kiểm tra quyền</h3>
              <p>
                Máy chủ kiểm tra tài khoản, quyền xem, phiên và tập phim khi tạo phiên, tải media và
                cấp license; KID phải khớp khi cấp license.
              </p>
              <Link href="/entitlements">
                Quản lý quyền xem <ArrowRight size={14} />
              </Link>
            </li>
            <li>
              <span>4</span>
              <h3>Giải mã để phát</h3>
              <p>
                Shaka Player dùng EME / ClearKey nhận license của phiên hợp lệ. File trong kho vẫn
                giữ nguyên dạng mã hóa.
              </p>
              <a href="#drm-logs">
                Xem nhật ký license <ArrowRight size={14} />
              </a>
            </li>
          </ol>
        </section>

        <section className="panel drm-inventory" aria-labelledby="drm-inventory-title">
          <div className="drm-section-heading">
            <span className="drm-step">02</span>
            <div>
              <h2 id="drm-inventory-title">Video đã có khóa mã hóa</h2>
              <p>Trạng thái xử lý và phát thử được hiển thị riêng cho từng tập.</p>
            </div>
          </div>
          <div className="drm-table-toolbar">
            <span>
              {visible.length} tài sản phù hợp · dùng ô tìm kiếm phía trên để tìm phim hoặc KID
            </span>
            <label>
              Trạng thái video
              <select
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setAssetLimit(8);
                }}
              >
                <option value="all">Tất cả</option>
                <option value="ready">Sẵn sàng</option>
                <option value="other">Chưa sẵn sàng</option>
              </select>
            </label>
          </div>
          <div className="drm-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Phim / tập</th>
                  <th>Xử lý mã hóa</th>
                  <th>Phát thử của Admin</th>
                  <th>Thông tin kỹ thuật</th>
                  <th>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visible.slice(0, assetLimit).map((key) => (
                  <tr key={key.id}>
                    <td>
                      <strong>{key.asset.episode.movie.title}</strong>
                      <small>
                        {key.asset.episode.title}
                        {key.asset.episode.movie.demo ? ' · Video demo' : ''}
                      </small>
                    </td>
                    <td>
                      <span
                        className={
                          'badge ' + (key.asset.status === 'READY' ? 'completed' : 'pending')
                        }
                      >
                        {key.asset.status === 'READY'
                          ? 'Đã mã hóa · Sẵn sàng'
                          : labels[key.asset.status] || key.asset.status}
                      </span>
                    </td>
                    <td>
                      {key.asset.verifiedAt ? (
                        <>
                          <span className="drm-success">Đã xác nhận</span>
                          <small>{date(key.asset.verifiedAt)}</small>
                        </>
                      ) : (
                        <span className="muted">Chưa xác nhận</span>
                      )}
                    </td>
                    <td>
                      <details>
                        <summary>KID · v{key.version}</summary>
                        <code className="drm-kid">{key.kid}</code>
                        <small>Mã định danh công khai, không dùng để giải mã.</small>
                      </details>
                    </td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={key.asset.status !== 'READY'}
                        onClick={() =>
                          onPreview({
                            episodeId: key.asset.episode.id,
                            title: key.asset.episode.movie.title + ' · ' + key.asset.episode.title,
                          })
                        }
                      >
                        <Play size={14} />
                        Phát thử
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!visible.length && (
            <p className="drm-empty">
              Không có tài sản phù hợp. Video mới tải lên được theo dõi tại mục Xử lý video.
            </p>
          )}
          {visible.length > assetLimit && (
            <Button variant="ghost" onClick={() => setAssetLimit(assetLimit + 8)}>
              Xem thêm video ({visible.length - assetLimit})
            </Button>
          )}
          <p className="drm-data-note">
            Danh sách này hiển thị tài sản gốc đã có bản ghi khóa. Các bản fingerprint theo người
            nhận được quản lý tại Security Center.
          </p>
        </section>

        <section id="drm-logs" className="panel drm-license" aria-labelledby="drm-license-title">
          <div className="drm-section-heading">
            <span className="drm-step">04</span>
            <div>
              <h2 id="drm-license-title">Nhật ký cấp phép giải mã</h2>
              <p>
                License là phản hồi cấp khóa cho trình phát sau khi kiểm tra quyền. Nhật ký này
                không chứa khóa giải mã.
              </p>
            </div>
          </div>
          <div className="drm-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Thời điểm</th>
                  <th>Kết quả</th>
                  <th>Diễn giải</th>
                  <th>Phiên xem</th>
                </tr>
              </thead>
              <tbody>
                {data.logs.slice(0, logLimit).map((log) => (
                  <tr key={log.id}>
                    <td>{date(log.createdAt)}</td>
                    <td>
                      <span className={'badge ' + (log.success ? 'completed' : 'rejected')}>
                        {log.success ? 'Đã cấp license' : 'Từ chối cấp'}
                      </span>
                    </td>
                    <td>
                      {log.reason === 'AUTHORIZED'
                        ? 'Phiên xem và KID hợp lệ tại thời điểm cấp.'
                        : log.reason === 'DENIED'
                          ? 'Yêu cầu không hợp lệ. Nhật ký không lưu nguyên nhân chi tiết.'
                          : 'Mã kết quả: ' + log.reason}
                    </td>
                    <td>
                      {log.playbackId ? (
                        <details>
                          <summary>Mã phiên xem</summary>
                          <code className="drm-kid">{log.playbackId}</code>
                        </details>
                      ) : (
                        'Không ghi nhận mã phiên'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!data.logs.length && (
            <p className="drm-empty">
              Chưa có yêu cầu license. Phát một video được cấp quyền rồi bấm Làm mới để xem nhật ký.
            </p>
          )}
          {data.logs.length > logLimit && (
            <Button variant="ghost" onClick={() => setLogLimit(logLimit + 8)}>
              Xem thêm yêu cầu ({data.logs.length - logLimit})
            </Button>
          )}
        </section>

        <section className="drm-explainer panel">
          <h2>Phân biệt để trình bày đồ án</h2>
          <div>
            <p>
              <strong>DRM / ClearKey</strong>Mã hóa video và cấp license cho phiên xem được phép.
            </p>
            <p>
              <strong>Mã kích hoạt / QR</strong>Cấp quyền xem phim; không tự giải mã video.
            </p>
            <p>
              <strong>Google Authenticator</strong>Xác thực tài khoản bằng mã 6 số; không phải thanh
              toán hay cấp quyền xem.
            </p>
            <p>
              <strong>Watermark / fingerprint</strong>Lớp hỗ trợ đối chiếu phiên hoặc bản sao; không
              thay thế mã hóa.
            </p>
          </div>
          <p className="drm-limit">
            <strong>Phạm vi đồ án:</strong> ClearKey và watermark hiển thị phục vụ học tập; không
            phải DRM thương mại, không ngăn quay màn hình và không phải bằng chứng pháp y.
          </p>
        </section>
      </details>
    </div>
  );
}
