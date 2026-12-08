'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../../packages/ui/api';
import { Player } from '../../../packages/ui/player';
import { Button } from '../../../packages/ui/button';
import { DrmProofPanel } from './drm-proof-panel';
import type { DrmAsset } from './drm-center';

type Lab = { id: string; token: string; csrf: string; expiresAt: string };
type Dossier = {
  title: string;
  source: { name: string; bytes: string; duration: number };
  status: string;
  drmEnabled: boolean;
  published: boolean;
  kid: string | null;
  files: { name: string; bytes: number; sha256: string }[];
  manifest: { contentProtection: boolean; kid: string | null; representations: string[] } | null;
};
export function DrmWorkflow({ assets }: { assets: DrmAsset[] }) {
  const choices = assets.filter((x) => !x.asset.episode.movie.deletedAt);
  const [selected, setSelected] = useState('');
  const episodeId = choices.some((x) => x.asset.episode.id === selected)
    ? selected
    : choices[0]?.asset.episode.id || '';
  return (
    <section className="drm-workflow">
      <header className="panel">
        <h2>Kiểm tra bảo vệ video</h2>
        <p>Chọn một tập phim để kiểm tra mã hóa và thử quyền xem.</p>
        <label>
          Chọn tập phim
          <select
            aria-label="Tập phim trình diễn DRM"
            value={episodeId}
            onChange={(e) => setSelected(e.target.value)}
          >
            {!choices.length && <option value="">Chưa có video DRM</option>}
            {choices.map((x) => (
              <option key={x.id} value={x.asset.episode.id}>
                {x.asset.episode.movie.title} — {x.asset.episode.title}
                {x.asset.episode.movie.demo ? ' · Demo' : ''}
              </option>
            ))}
          </select>
        </label>
        <nav className="drm-workflow-nav" aria-label="Các bước DRM">
          <a href="#drm-input">1. Video đã chọn</a>
          <a href="#drm-proof">2. Kiểm tra mã hóa</a>
          <a href="#drm-lab">3. Thử quyền xem</a>
        </nav>
      </header>
      {episodeId && <EpisodeWorkflow key={episodeId} episodeId={episodeId} assets={assets} />}
    </section>
  );
}
function EpisodeWorkflow({ episodeId, assets }: { episodeId: string; assets: DrmAsset[] }) {
  const [dossier, setDossier] = useState<Dossier | null>(null);
  const [lab, setLab] = useState<Lab | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hasAccess, setHasAccess] = useState(false);
  const [licenseAllowed, setLicenseAllowed] = useState(true);
  const [events, setEvents] = useState<{ time: string; message: string }[]>([]);
  const eventList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    if (eventList.current) eventList.current.scrollTop = eventList.current.scrollHeight;
  }, [events]);
  const record = (message: string) =>
    setEvents((old) => [...old.slice(-99), { time: new Date().toISOString(), message }]);
  useEffect(() => {
    let ignore = false;
    api('/admin/drm/dossier/' + episodeId)
      .then((data) => {
        if (!ignore) setDossier(data);
      })
      .catch((e) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [episodeId]);
  useEffect(
    () => () => {
      if (lab) void api('/admin/drm/lab/' + lab.id, { action: 'close' }).catch(() => {});
    },
    [lab],
  );
  async function action(name: string) {
    setBusy(true);
    setError('');
    setPlaying(false);
    try {
      if (name === 'create') {
        const created = await api('/admin/drm/lab', { episodeId });
        setLab({ ...created, csrf: created.labCsrf });
        setHasAccess(false);
        setLicenseAllowed(true);
        setEvents([]);
        record('Đã tạo phiên USER thử nghiệm riêng · chưa có quyền xem · hạn 20 phút');
      } else if (lab) {
        await api('/admin/drm/lab/' + lab.id, { action: name });
        if (name === 'grant') setHasAccess(true);
        if (name === 'revoke') setHasAccess(false);
        if (name === 'deny-license') setLicenseAllowed(false);
        if (name === 'allow-license') setLicenseAllowed(true);
        record(
          (
            {
              grant: 'Đã cấp quyền xem',
              revoke: 'Đã thu hồi quyền và phiên phát',
              'deny-license': 'Máy chủ sẽ từ chối license trong phép thử',
              'allow-license': 'Đã cho phép xét cấp license',
              close: 'Đã kết thúc phiên thử',
            } as Record<string, string>
          )[name],
        );
        if (name === 'close') setLab(null);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <section id="drm-input" className="panel">
        <h2>1. Video đã chọn</h2>
        {!dossier ? (
          <p>{error || 'Đang đọc thông tin video…'}</p>
        ) : (
          <>
            <h3>{dossier.title}</h3>
            <p>
              {dossier.source.duration.toFixed(1)} giây ·{' '}
              {(Number(dossier.source.bytes) / 1048576).toFixed(2)} MB ·{' '}
              {dossier.status === 'READY' ? 'Đã xử lý xong' : 'Chưa sẵn sàng'}
            </p>
            {assets.some((x) => x.asset.episode.id === episodeId && x.asset.episode.movie.demo) && (
              <p className="muted">Nội dung demo minh họa cho đồ án.</p>
            )}
            <details className="drm-technical">
              <summary>Xem cách đóng gói và thông tin kỹ thuật</summary>
              <div className="drm-dossier-grid">
                <div>
                  <h4>Video nguồn</h4>
                  <p>
                    {dossier.source.name} · {(Number(dossier.source.bytes) / 1048576).toFixed(2)} MB
                  </p>
                  <p>
                    {dossier.source.duration.toFixed(1)} giây · {dossier.status}
                  </p>
                  <small>
                    Video nguồn nằm trong kho riêng, không cung cấp đường tải công khai.
                  </small>
                </div>
                <div>
                  <h4>Sản phẩm đóng gói</h4>
                  <p>FFmpeg → Shaka Packager → MPEG-DASH</p>
                  <ul>
                    {dossier.files.map((f) => (
                      <li key={f.name}>
                        <code>{f.name}</code> · {f.bytes.toLocaleString('vi-VN')} byte
                        <details>
                          <summary>SHA-256 dữ liệu lưu trữ</summary>
                          <code>{f.sha256}</code>
                        </details>
                      </li>
                    ))}
                  </ul>
                  <small>Danh sách mẫu đầu ra để kiểm chứng, không phải toàn bộ phân đoạn.</small>
                </div>
                <div>
                  <h4>Thông tin đọc từ manifest</h4>
                  <p>
                    ContentProtection:{' '}
                    {dossier.manifest
                      ? dossier.manifest.contentProtection
                        ? 'Có khai báo'
                        : 'Không có'
                      : 'Chưa có manifest'}
                  </p>
                  <code className="drm-kid">KID: {dossier.manifest?.kid || 'Chưa có'}</code>
                  <p>
                    Representation:{' '}
                    {dossier.manifest?.representations.join(', ') || 'Chưa ghi nhận'}
                  </p>
                </div>
              </div>
              <p className="muted">
                KID là mã định danh công khai. Khóa được bọc bằng AES-256-GCM khi lưu; không hiển
                thị trong hồ sơ. Khai báo manifest cần được đối chiếu bằng phép thử bên dưới.
              </p>
            </details>
          </>
        )}
      </section>
      <DrmProofPanel keys={assets} selectedEpisodeId={episodeId} />
      <section id="drm-lab" className="panel">
        <h2>3. Thử quyền xem</h2>
        <p>
          Dùng tài khoản thử riêng. Tài khoản và quyền xem của người dùng thật không bị thay đổi.
        </p>
        <div className="drm-next-step" role="status">
          {!lab
            ? 'Bắt đầu bằng cách tạo phiên thử bên dưới.'
            : !hasAccess
              ? 'Chưa có quyền xem. Bấm Phát phiên mới để kiểm tra việc từ chối, sau đó Cấp quyền.'
              : !licenseAllowed
                ? 'Đã có quyền nhưng đang chặn license (giấy phép giải mã). Phát phiên mới để thấy video bị chặn.'
                : 'Đã cấp quyền và cho phép license. Bấm Phát phiên mới, rồi nhấn Play để xem.'}
        </div>
        <div className="drm-lab-actions">
          {!lab && (
            <Button disabled={busy || !dossier?.published} onClick={() => action('create')}>
              Tạo phiên USER thử nghiệm
            </Button>
          )}
          {lab && (
            <>
              {!hasAccess && (
                <Button disabled={busy} onClick={() => action('grant')}>
                  Cấp quyền
                </Button>
              )}
              {hasAccess && (
                <Button disabled={busy} variant="outline" onClick={() => action('revoke')}>
                  Thu hồi quyền
                </Button>
              )}
              {hasAccess && licenseAllowed && (
                <Button disabled={busy} variant="outline" onClick={() => action('deny-license')}>
                  Từ chối license
                </Button>
              )}
              {!licenseAllowed && (
                <Button disabled={busy} variant="outline" onClick={() => action('allow-license')}>
                  Cho phép license
                </Button>
              )}
              <Button disabled={busy} variant="ghost" onClick={() => action('close')}>
                Kết thúc
              </Button>
            </>
          )}
        </div>
        {dossier && !dossier.published && (
          <p>
            Hãy phát thử và phát hành tập phim trong Quản lý phim trước khi kiểm chứng quyền USER.
          </p>
        )}
        {lab && (
          <p>
            Phiên thử hết hạn lúc {new Date(lab.expiresAt).toLocaleTimeString('vi-VN')}. Đổi tập
            phim sẽ kết thúc phiên thử hiện tại.
          </p>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div id="drm-events">
          <Button
            disabled={!lab || busy}
            onClick={() => {
              setRun((x) => x + 1);
              setPlaying(true);
              record('Bắt đầu phép thử bằng phiên phát mới');
            }}
          >
            Phát phiên mới
          </Button>
          <div className="drm-dossier-grid drm-play-grid">
            <div>
              {playing && lab ? (
                <Player key={run} episodeId={episodeId} lab={lab} onEvidence={record} />
              ) : (
                <p className="drm-empty">Kết quả phát thử sẽ xuất hiện ở đây.</p>
              )}
            </div>
            <details className="drm-session-log">
              <summary>Xem nhật ký và tải bằng chứng</summary>
              <ol ref={eventList} className="drm-event-list" aria-live="polite">
                {events.map((e, i) => (
                  <li key={i}>
                    <time>{new Date(e.time).toLocaleTimeString('vi-VN')}</time> {e.message}
                  </li>
                ))}
              </ol>
              {!events.length && <p>Chưa thực hiện phép thử.</p>}
              <Button
                variant="outline"
                disabled={!events.length}
                onClick={() => {
                  const url = URL.createObjectURL(
                    new Blob(
                      [
                        JSON.stringify(
                          {
                            episodeId,
                            exportedAt: new Date().toISOString(),
                            scope: 'Sự kiện trình duyệt; không phải chứng thực độc lập',
                            events,
                          },
                          null,
                          2,
                        ),
                      ],
                      { type: 'application/json' },
                    ),
                  );
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'comngon-drm-session.json';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                }}
              >
                Tải nhật ký phiên thử
              </Button>
            </details>
          </div>
          <p className="muted">
            Thu hồi chỉ chặn yêu cầu tiếp theo, không lấy lại dữ liệu đã giải mã. ClearKey phục vụ
            học tập, không phải DRM thương mại.
          </p>
        </div>
      </section>
    </>
  );
}
