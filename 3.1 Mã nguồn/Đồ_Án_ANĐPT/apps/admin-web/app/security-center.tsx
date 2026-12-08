'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Fingerprint,
  ScanEye,
  ClipboardCheck,
  Activity,
  RefreshCw,
  Upload,
  LockKeyhole,
} from 'lucide-react';
import { api, date } from '../../../packages/ui/api';
import { Button } from '../../../packages/ui/button';
import { Modal } from '../../../packages/ui/modal';
import { Localized } from '../../../packages/ui/i18n';

const tabs = [
  ['identity', 'Identity & Access', ShieldCheck],
  ['tracing', 'Content Tracing', Fingerprint],
  ['watermarks', 'Watermark Lab', ScanEye],
  ['assessment', 'Security Assessment', ClipboardCheck],
  ['monitoring', 'Security Monitoring', Activity],
] as const;
const topicGuide: Record<string, [string, string]> = {
  identity: [
    'Đề tài 12 · Danh tính, MFA và quyền truy cập',
    'MFA xác thực người đăng nhập. Quyền xem quyết định phim được phép phát; cả media và license DRM đều kiểm tra lại quyền. QR kích hoạt là cách nhận quyền do Admin cấp, không phải thanh toán.',
  ],
  tracing: [
    'Đề tài 10 · Truy vết bản sao nội dung',
    'Đối chiếu mã phiên hoặc tạo bản fingerprint riêng trên clip demo, nhúng trước khi mã hóa CENC. Kết quả đối chiếu hỗ trợ điều tra, không tự kết luận người vi phạm.',
  ],
  watermarks: [
    'Đề tài 8 · Thủy vân số',
    'Watermark hiển thị theo phiên được dùng trong player. Phần DCT thử nghiệm đo chất lượng và độ bền sau biến đổi; đây là lớp bổ trợ cho DRM.',
  ],
  assessment: [
    'Đề tài 11 · Đánh giá an toàn tài sản số',
    'Nhập kết quả kiểm thử thật cho quyền truy cập, media, license, QR replay và các rủi ro khác. Theo dõi bằng chứng, khắc phục và kiểm thử lại; không tự sinh số liệu quét.',
  ],
  monitoring: [
    'Giám sát các lớp bảo vệ',
    'Theo dõi sự kiện đăng nhập, MFA và truy cập bị từ chối trong luồng bảo vệ nội dung. Số liệu lấy từ hoạt động ghi nhận trong hệ thống.',
  ],
};
const statusLabels: Record<string, string> = {
  QUEUED: 'Đang chờ',
  PROCESSING: 'Đang xử lý',
  READY: 'Sẵn sàng',
  COMPLETED: 'Hoàn tất',
  FAILED: 'Thất bại',
  OPEN: 'Đang mở',
  ANALYZED: 'Đã phân tích',
  CLOSED: 'Đã đóng',
  PASS: 'Đạt',
  FAIL: 'Không đạt',
  SKIPPED: 'Chưa chạy',
  IN_PROGRESS: 'Đang khắc phục',
  FIXED: 'Đã kiểm thử lại',
  ACCEPTED: 'Chấp nhận rủi ro',
};
const state = (s: string) => (
  <span className={'badge ' + s.toLowerCase()}>{statusLabels[s] || s}</span>
);
function Table({ headings, rows }: { headings: string[]; rows: React.ReactNode[][] }) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / 10));
  const current = Math.min(page, pages - 1);
  return (
    <div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {headings.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.slice(current * 10, current * 10 + 10).map((r, i) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={headings.length}>
                  <div className="empty compact">
                    Chưa có bản ghi. Dữ liệu xuất hiện từ hoạt động thực tế.
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <div className="security-pagination">
          <span>
            {rows.length} bản ghi · Trang {current + 1}/{pages}
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={!current}
            onClick={() => setPage(current - 1)}
          >
            Trước
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={current === pages - 1}
            onClick={() => setPage(current + 1)}
          >
            Sau
          </Button>
        </div>
      )}
    </div>
  );
}
const person = (u: any) => (
  <span>
    <strong>{u?.name}</strong>
    <small className="muted block">{u?.email}</small>
  </span>
);
function Metrics({ values }: { values: [string, number | string][] }) {
  return (
    <div className="security-metrics">
      {values.map(([label, value]) => (
        <div className="panel" key={label}>
          <span className="muted">{label}</span>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  );
}
export function SecurityCenter({
  path,
  movies,
  users,
}: {
  path: string;
  movies: any[];
  users: any[];
}) {
  const tab = path.split('/')[2] || 'identity';
  const [data, setData] = useState<any>(null),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<any>(null),
    [details, setDetails] = useState<any>(null);
  const load = useCallback(async () => {
    try {
      setData(
        await api(
          '/admin/security/' + tab + (tab === 'tracing' ? '?q=' + encodeURIComponent(query) : ''),
        ),
      );
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [tab, query]);
  useEffect(() => {
    setData(null);
    void load();
  }, [load]);
  useEffect(() => {
    if (!['tracing', 'watermarks', 'monitoring'].includes(tab)) return;
    const id = setInterval(() => void load(), 5000);
    return () => clearInterval(id);
  }, [tab, load]);
  async function mutate(url: string, body: any = {}) {
    setBusy(true);
    setError('');
    try {
      await api('/admin/security/' + url, body);
      setNotice('Đã lưu thay đổi');
      setDialog(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function uploadEvidence(id: string, file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      const me = await api('/auth/me');
      const form = new FormData();
      form.append('video', file);
      const r = await fetch('/api/v1/admin/security/investigations/' + id + '/upload', {
        method: 'POST',
        headers: { 'X-CSRF-Token': me.csrf },
        body: form,
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.message);
      setNotice('Đã nhận mẫu. Worker đang chờ phân tích.');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function importReport(file?: File) {
    if (!file) return;
    try {
      if (file.size > 250000) throw new Error('Báo cáo tối đa 250 KB.');
      await mutate('assessment/import', JSON.parse(await file.text()));
    } catch (e: any) {
      setError(e.message);
    }
  }
  const formData = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget));
  };
  return (
    <Localized>
      <div className="security-center">
        <div className="security-banner">
          <ShieldCheck size={30} />
          <div>
            <strong>Trung tâm bảo vệ nội dung</strong>
            <p>Danh tính · Phân phối media · Truy vết · Kiểm chứng</p>
          </div>
          <span className="badge">RESEARCH</span>
        </div>
        <nav className="security-tabs" aria-label="Security Center">
          {tabs.map(([key, label, Icon]) => (
            <Link key={key} href={'/security/' + key} className={tab === key ? 'active' : ''}>
              <Icon size={17} />
              {label}
            </Link>
          ))}
        </nav>
        {topicGuide[tab] && (
          <section className="notice topic-guide">
            <div>
              <strong>{topicGuide[tab][0]}</strong>
              <p>{topicGuide[tab][1]}</p>
              <Link href="/drm">Mở kiểm chứng mã hóa DRM →</Link>
            </div>
          </section>
        )}
        <div className="section-title">
          <h2>{tabs.find((t) => t[0] === tab)?.[1]}</h2>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw size={15} />
            Làm mới
          </Button>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="security-notice" role="status">
            {notice}
          </p>
        )}
        {!data ? (
          <div className="skeleton hero-skeleton" />
        ) : (
          <>
            {tab === 'identity' && (
              <>
                <Metrics
                  values={[
                    ['Vai trò', data.roles.length],
                    ['Phiên đang hiệu lực', data.sessions.length],
                    ['Thiết bị đã ghi nhận', data.devices.length],
                    ['Giới hạn phiên xem', data.policy.maxPlaybackSessions],
                  ]}
                />
                <div className="security-two">
                  <section className="panel">
                    <h3>Chính sách phiên và watermark</h3>
                    <form
                      onSubmit={(e) => {
                        const d = formData(e);
                        void mutate('policy', {
                          maxPlaybackSessions: Number(d.limit),
                          watermarkOpacity: Number(d.opacity),
                        });
                      }}
                    >
                      <label>
                        Số phiên xem đồng thời (1–5)
                        <input
                          name="limit"
                          type="number"
                          min={1}
                          max={5}
                          defaultValue={data.policy.maxPlaybackSessions}
                          required
                        />
                      </label>
                      <label>
                        Độ trong suốt watermark (0.2–0.8)
                        <input
                          name="opacity"
                          type="number"
                          step="0.05"
                          min="0.2"
                          max="0.8"
                          defaultValue={data.policy.watermarkOpacity}
                          required
                        />
                      </label>
                      <p className="muted">Giảm giới hạn sẽ thu hồi các phiên xem cũ vượt mức.</p>
                      <Button disabled={busy}>Lưu chính sách</Button>
                    </form>
                  </section>
                  <section className="panel">
                    <h3>Vai trò và quyền</h3>
                    <p>
                      <b>USER</b> — gửi yêu cầu, kích hoạt mã và phát nội dung có quyền.
                    </p>
                    <p>
                      <b>ADMIN</b> — quản trị, phê duyệt, điều tra và xem báo cáo.
                    </p>
                    <p className="muted">
                      MFA phải được người dùng tự đăng ký trước khi nâng vai trò. Mọi thay đổi vai
                      trò sẽ thu hồi các phiên đăng nhập.
                    </p>
                    <Link href="/entitlements" className="text-link">
                      Quản lý quyền theo bộ phim →
                    </Link>
                  </section>
                </div>
                <section className="panel">
                  <h3>Phân công vai trò</h3>
                  <Table
                    headings={['Tài khoản', 'Vai trò', 'MFA', 'Thao tác']}
                    rows={data.users.map((u: any) => [
                      person(u),
                      state(u.roleName),
                      u.mfaEnabled ? 'Đã bật' : 'Chưa bật',
                      <Button
                        key={u.id}
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => setDialog({ kind: 'role', user: u })}
                      >
                        Đổi vai trò
                      </Button>,
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Phiên đăng nhập</h3>
                  <Table
                    headings={['Tài khoản', 'Trình duyệt', 'Hết hạn', 'MFA', 'Thao tác']}
                    rows={data.sessions.map((s: any) => [
                      person(s.user),
                      <span className="security-agent" title={s.device?.label}>
                        {s.device?.label || 'Phiên trước nâng cấp'}
                      </span>,
                      date(s.expiresAt),
                      s.user.roleName === 'ADMIN'
                        ? 'Không yêu cầu'
                        : s.mfaVerified
                          ? 'Đã xác thực'
                          : 'Chờ MFA',
                      <Button
                        key={s.id}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDialog({
                            kind: 'confirm',
                            title: 'Thu hồi phiên đăng nhập?',
                            url: 'sessions/' + s.id + '/revoke',
                          })
                        }
                      >
                        Thu hồi
                      </Button>,
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Thiết bị / định danh trình duyệt</h3>
                  <p className="muted">
                    Dựa trên cookie ngẫu nhiên, không phải nhận diện phần cứng. Xóa cookie có thể
                    tạo định danh mới.
                  </p>
                  <Table
                    headings={['Tài khoản', 'Thiết bị', 'Gần nhất', 'Trạng thái', 'Thao tác']}
                    rows={data.devices.map((d: any) => [
                      person(d.user),
                      <span className="security-agent" title={d.label}>
                        {d.label}
                      </span>,
                      date(d.lastSeenAt),
                      d.revokedAt ? 'Đã thu hồi' : 'Đang được phép',
                      <Button
                        key={d.id}
                        size="sm"
                        variant="outline"
                        disabled={!!d.revokedAt}
                        onClick={() =>
                          setDialog({
                            kind: 'confirm',
                            title: 'Thu hồi thiết bị và các phiên liên quan?',
                            url: 'devices/' + d.id + '/revoke',
                          })
                        }
                      >
                        Thu hồi
                      </Button>,
                    ])}
                  />
                </section>
              </>
            )}
            {tab === 'monitoring' && (
              <>
                <Metrics
                  values={[
                    ['Sự kiện đã ghi nhận', data.total],
                    ['Chưa xem xét', data.open],
                    ['Phiên đang xem', data.active],
                  ]}
                />
                <p className="muted">
                  Cảnh báo theo quy tắc, không kết luận tài khoản bị xâm nhập. Dấu mạng được HMAC;
                  reverse proxy cần cấu hình trusted proxy riêng.
                </p>
                <section className="panel">
                  <Table
                    headings={['Thời gian', 'Sự kiện', 'Mức độ', 'Chi tiết', 'Xem xét']}
                    rows={data.events.map((e: any) => [
                      date(e.createdAt),
                      e.kind,
                      state(e.severity),
                      e.detail,
                      e.acknowledgedAt ? (
                        date(e.acknowledgedAt)
                      ) : (
                        <Button
                          key={e.id}
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => void mutate('events/' + e.id + '/acknowledge')}
                        >
                          Đã xem xét
                        </Button>
                      ),
                    ])}
                  />
                </section>
              </>
            )}
            {tab === 'tracing' && (
              <>
                <div className="security-toolbar">
                  <input
                    aria-label="Tìm fingerprint"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm CN-… hoặc mã nhúng"
                  />
                  <Button onClick={() => setDialog({ kind: 'fingerprint' })}>
                    <Fingerprint size={16} />
                    Tạo bản sao thử nghiệm
                  </Button>
                  <Button variant="outline" onClick={() => setDialog({ kind: 'investigation' })}>
                    Mở điều tra
                  </Button>
                </div>
                <p className="muted">
                  Mã CN là định danh phiên hiển thị. Mã DCT nằm trong nội dung bản sao riêng người
                  nhận. Kết quả đối chiếu chỉ là đầu mối, không phải kết luận phát tán.
                </p>
                <section className="panel">
                  <h3>Fingerprint nhúng · clip DEMO ≤30 giây</h3>
                  <Table
                    headings={[
                      'Mã nhúng',
                      'Người nhận',
                      'Nội dung',
                      'Trạng thái',
                      'Đánh giá',
                      'Thao tác',
                    ]}
                    rows={data.fingerprints.map((f: any) => [
                      <code>{f.code}</code>,
                      person(f.user),
                      f.episode.movie.title + ' / ' + f.episode.title,
                      state(f.status),
                      f.metrics ? (
                        <Button size="sm" variant="outline" onClick={() => setDetails(f.metrics)}>
                          Kết quả
                        </Button>
                      ) : (
                        f.error || 'Đang chờ worker'
                      ),
                      f.revokedAt ? (
                        'Đã thu hồi'
                      ) : (
                        <Button
                          key={f.id}
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDialog({
                              kind: 'confirm',
                              title: 'Thu hồi bản sao và phiên đang dùng?',
                              url: 'fingerprints/' + f.id + '/revoke',
                            })
                          }
                        >
                          Thu hồi
                        </Button>
                      ),
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Lịch sử phiên / fingerprint hiển thị</h3>
                  <Table
                    headings={['Mã phiên', 'Tài khoản', 'Video', 'Bắt đầu', 'Gần nhất', 'Loại']}
                    rows={data.sessions.map((s: any) => [
                      <code>{s.watermark}</code>,
                      person(s.user),
                      s.episode.movie.title + ' / ' + s.episode.title,
                      date(s.createdAt),
                      date(s.lastSeenAt),
                      s.fingerprintId ? 'Overlay + bản sao DCT' : 'Overlay',
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Hồ sơ điều tra</h3>
                  <Table
                    headings={['Hồ sơ', 'Trạng thái', 'Đối chiếu', 'Bằng chứng', 'Thao tác']}
                    rows={data.investigations.map((i: any) => [
                      <span>
                        <strong>{i.title}</strong>
                        <small className="block muted">
                          {date(i.createdAt)} · {i.sessionCode}
                        </small>
                      </span>,
                      state(i.status),
                      i.fingerprint
                        ? person(i.fingerprint.user)
                        : i.extractedCode
                          ? 'Có mã, không có đối chiếu'
                          : 'Chưa có đối chiếu',
                      i.result ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setDetails({ ...i.result, sha256: i.sourceSha256, notes: i.notes })
                          }
                        >
                          Xem phân tích
                        </Button>
                      ) : (
                        i.error || 'Chưa phân tích'
                      ),
                      <div className="security-actions">
                        {!i.sourceSha256 && i.status !== 'CLOSED' && (
                          <label className="button-upload">
                            <Upload size={14} />
                            Upload MP4
                            <input
                              aria-label={'Upload mẫu ' + i.title}
                              type="file"
                              accept="video/mp4"
                              disabled={busy}
                              onChange={(e) => void uploadEvidence(i.id, e.target.files?.[0])}
                            />
                          </label>
                        )}
                        {!['QUEUED', 'PROCESSING', 'CLOSED'].includes(i.status) && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setDialog({ kind: 'close', id: i.id })}
                          >
                            Kết luận
                          </Button>
                        )}
                      </div>,
                    ])}
                  />
                </section>
              </>
            )}
            {tab === 'watermarks' && (
              <>
                <div className="security-two">
                  <section className="panel">
                    <h3>Watermark nhận diện chủ sở hữu</h3>
                    <p>
                      Thí nghiệm DCT trên ảnh mẫu nội bộ: nhúng mã, trích xuất, đo PSNR/SSIM và thử
                      JPEG, resize, crop.
                    </p>
                    <Button onClick={() => setDialog({ kind: 'watermark' })}>
                      <ScanEye size={16} />
                      Chạy thí nghiệm DCT
                    </Button>
                  </section>
                  <section className="panel">
                    <h3>Phân biệt ba lớp</h3>
                    <p>
                      <b>ComNgon + CN</b>: overlay đổi vị trí/độ trong suốt.
                    </p>
                    <p>
                      <b>Owner watermark</b>: mã bản quyền trong ảnh mẫu.
                    </p>
                    <p>
                      <b>Recipient fingerprint</b>: mã người nhận trong bản sao video thử nghiệm.
                    </p>
                    <p className="muted">
                      Không triển khai DCT cho toàn bộ kho phim. Chưa chống thông đồng hoặc giả mạo
                      mã.
                    </p>
                  </section>
                </div>
                <section className="panel">
                  <Table
                    headings={[
                      'Chủ sở hữu',
                      'Mã',
                      'Trạng thái',
                      'PSNR / SSIM',
                      'Trích xuất',
                      'Báo cáo',
                    ]}
                    rows={data.map((w: any) => [
                      w.owner,
                      <code>{w.code}</code>,
                      state(w.status),
                      w.metrics
                        ? `${w.metrics.baseline.psnrDb.toFixed(2)} dB / ${w.metrics.baseline.ssim.toFixed(4)}`
                        : '—',
                      w.metrics
                        ? `${w.metrics.trials.filter((t: any) => t.identified).length}/${w.metrics.sampleCount} phép thử`
                        : '—',
                      w.metrics ? (
                        <Button size="sm" variant="outline" onClick={() => setDetails(w.metrics)}>
                          Xem từng phép thử
                        </Button>
                      ) : (
                        w.error || date(w.createdAt)
                      ),
                    ])}
                  />
                </section>
              </>
            )}
            {tab === 'assessment' && (
              <>
                <Metrics
                  values={[
                    ['Test case', data.totalCases],
                    ['Đạt (mới nhất)', data.passed],
                    ['Không đạt', data.failed],
                    ['Chưa chạy', data.skipped],
                  ]}
                />
                <div className="security-toolbar">
                  <label className="button-upload">
                    <Upload size={16} />
                    Nhập báo cáo JSON
                    <input
                      aria-label="Nhập báo cáo bảo mật"
                      type="file"
                      accept="application/json,.json"
                      disabled={busy}
                      onChange={(e) => void importReport(e.target.files?.[0])}
                    />
                  </label>
                  <Button
                    variant="outline"
                    onClick={() => {
                      const url = URL.createObjectURL(
                        new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                      );
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'comngon-security-summary.json';
                      a.click();
                      URL.revokeObjectURL(url);
                    }}
                  >
                    Xuất tổng hợp
                  </Button>
                </div>
                <p className="muted">
                  Chỉ nhập kiểm thử ComNgon được phép. Định dạng chuẩn trong docs/security; chuyển
                  báo cáo gốc bằng scripts/import-security-report.ts. Bằng chứng được lọc secret phổ
                  biến; người nhập vẫn phải rà soát trước khi chia sẻ. PASS không đồng nghĩa hệ
                  thống an toàn tuyệt đối.
                </p>
                <section className="panel">
                  <h3>Lỗ hổng đã ghi nhận ({data.vulnerabilities.length})</h3>
                  <Table
                    headings={['Phát hiện', 'Mức độ', 'Module', 'Trạng thái', 'Thao tác']}
                    rows={data.vulnerabilities.map((v: any) => [
                      v.title,
                      state(v.severity),
                      v.module,
                      state(v.status),
                      <Button
                        key={v.id}
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: 'vulnerability', value: v })}
                      >
                        Chi tiết / xử lý
                      </Button>,
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Kết quả gần nhất theo test case</h3>
                  <Table
                    headings={['Test case', 'Module', 'Kết quả', 'Thực hiện', 'Bằng chứng']}
                    rows={data.results.map((r: any) => [
                      r.testCase.title,
                      r.testCase.module,
                      state(r.status),
                      date(r.executedAt),
                      <Button
                        key={r.id}
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setDetails({ id: r.id, evidence: r.evidence, case: r.testCase.key })
                        }
                      >
                        Xem
                      </Button>,
                    ])}
                  />
                </section>
                <section className="panel">
                  <h3>Lịch sử nhập báo cáo</h3>
                  <Table
                    headings={['Báo cáo', 'Công cụ', 'Thực hiện', 'Kết quả', 'Phát hiện']}
                    rows={data.reports.map((r: any) => [
                      r.title,
                      r.tool,
                      date(r.executedAt),
                      r._count.results,
                      r._count.vulnerabilities,
                    ])}
                  />
                </section>
              </>
            )}
          </>
        )}
        {details && (
          <Modal title="Bằng chứng / kết quả thí nghiệm" onClose={() => setDetails(null)} wide>
            {details.trials && (
              <>
                <Metrics
                  values={[
                    [
                      'PSNR trước nén',
                      (details.baseline?.psnrDb || details.psnrDb)?.toFixed(2) + ' dB',
                    ],
                    ['SSIM', (details.baseline?.ssim || details.ssim)?.toFixed(4)],
                    [
                      'Nhận dạng',
                      details.trials.filter((t: any) => t.identified).length +
                        '/' +
                        details.trials.length,
                    ],
                  ]}
                />
                <Table
                  headings={['Phép biến đổi', 'Nhận dạng', 'Mã trích xuất', 'Bit chính xác']}
                  rows={details.trials.map((t: any) => [
                    t.attack,
                    state(t.identified ? 'PASS' : 'FAIL'),
                    t.code || 'Không xác định',
                    t.bitAccuracy === undefined ? '—' : (t.bitAccuracy * 100).toFixed(1) + '%',
                  ])}
                />
              </>
            )}
            {details.conclusion && (
              <>
                <p>{details.conclusion}</p>
                <p>
                  Mã trích xuất: <code>{details.code || 'Không xác định'}</code>
                </p>
              </>
            )}
            <details open={!details.trials && !details.conclusion}>
              <summary>Dữ liệu chi tiết</summary>
              <pre className="security-json">{JSON.stringify(details, null, 2)}</pre>
            </details>
            <p className="muted">Giữ nguyên các phép thử thất bại để đánh giá đúng giới hạn.</p>
          </Modal>
        )}
        {dialog && (
          <Modal
            title={
              dialog.title ||
              (
                {
                  role: 'Thay đổi vai trò',
                  fingerprint: 'Bản sao fingerprint thử nghiệm',
                  investigation: 'Hồ sơ điều tra mới',
                  close: 'Kết luận điều tra',
                  watermark: 'Thí nghiệm watermark',
                  vulnerability: 'Xử lý phát hiện',
                } as any
              )[dialog.kind]
            }
            onClose={() => setDialog(null)}
          >
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {dialog.kind === 'confirm' ? (
              <>
                <p>Thay đổi có hiệu lực ngay tại API, media và license.</p>
                <Button disabled={busy} onClick={() => void mutate(dialog.url)}>
                  Xác nhận
                </Button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  const d = formData(e);
                  if (dialog.kind === 'role')
                    void mutate('roles/' + dialog.user.id, { role: d.role });
                  if (dialog.kind === 'fingerprint')
                    void mutate('fingerprints', { userId: d.userId, episodeId: d.episodeId });
                  if (dialog.kind === 'investigation')
                    void mutate('investigations', {
                      title: d.title,
                      notes: d.notes,
                      sessionCode: d.sessionCode || undefined,
                    });
                  if (dialog.kind === 'close')
                    void mutate('investigations/' + dialog.id + '/close', { notes: d.notes });
                  if (dialog.kind === 'watermark') void mutate('watermarks', { owner: d.owner });
                  if (dialog.kind === 'vulnerability')
                    void mutate('vulnerabilities/' + dialog.value.id, {
                      status: d.status,
                      remediation: d.remediation,
                      retestResultId: d.retestResultId || undefined,
                    });
                }}
              >
                {dialog.kind === 'role' && (
                  <>
                    <p>{dialog.user.email}</p>
                    <label>
                      Vai trò
                      <select name="role" defaultValue={dialog.user.roleName}>
                        <option>USER</option>
                        <option>ADMIN</option>
                      </select>
                    </label>
                    <p className="muted">
                      Admin mới cần MFA đã đăng ký. Phiên của tài khoản sẽ bị thu hồi.
                    </p>
                  </>
                )}
                {dialog.kind === 'fingerprint' && (
                  <>
                    <label>
                      Người nhận
                      <select name="userId" required>
                        {users
                          .filter((u) => u.roleName === 'USER' || u.role === 'USER')
                          .map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.email}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label>
                      Tập phim demo
                      <select name="episodeId" required>
                        {movies
                          .filter((m) => m.demo && m.published)
                          .flatMap((m) =>
                            m.episodes.map((e: any) => (
                              <option key={e.id} value={e.id}>
                                {m.title} · {e.title}
                              </option>
                            )),
                          )}
                      </select>
                    </label>
                    <p className="muted">
                      Người nhận phải có quyền trước. Mỗi người/tập chỉ tạo một bản thử nghiệm. Bản
                      mã hóa được chọn tự động khi người nhận mở tập.
                    </p>
                  </>
                )}
                {dialog.kind === 'investigation' && (
                  <>
                    <label>
                      Tên hồ sơ
                      <input name="title" required minLength={3} maxLength={120} />
                    </label>
                    <label>
                      Mã CN đã đọc (tùy chọn)
                      <input name="sessionCode" placeholder="CN-…" />
                    </label>
                    <label>
                      Ghi chú
                      <textarea name="notes" maxLength={4000} />
                    </label>
                  </>
                )}
                {dialog.kind === 'close' && (
                  <label>
                    Kết luận và giới hạn chứng cứ
                    <textarea name="notes" required minLength={3} maxLength={4000} />
                  </label>
                )}
                {dialog.kind === 'watermark' && (
                  <label>
                    Chủ sở hữu nội dung
                    <input
                      name="owner"
                      defaultValue="ComNgon Research"
                      required
                      minLength={3}
                      maxLength={80}
                    />
                  </label>
                )}
                {dialog.kind === 'vulnerability' && (
                  <>
                    <h3>{dialog.value.title}</h3>
                    <p>{dialog.value.description}</p>
                    <pre className="security-json">{dialog.value.evidence}</pre>
                    <label>
                      Trạng thái
                      <select name="status" defaultValue={dialog.value.status}>
                        {['OPEN', 'IN_PROGRESS', 'FIXED', 'ACCEPTED'].map((s) => (
                          <option key={s} value={s}>
                            {statusLabels[s]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Phương án khắc phục
                      <textarea
                        name="remediation"
                        defaultValue={dialog.value.remediation}
                        required
                        maxLength={4000}
                      />
                    </label>
                    <label>
                      Kết quả kiểm thử lại
                      <select
                        name="retestResultId"
                        defaultValue={dialog.value.retestResultId || ''}
                      >
                        <option value="">Chưa có</option>
                        {data.results
                          ?.filter(
                            (r: any) =>
                              r.status === 'PASS' && r.testCase.module === dialog.value.module,
                          )
                          .map((r: any) => (
                            <option key={r.id} value={r.id}>
                              {r.testCase.title} · {date(r.executedAt)}
                            </option>
                          ))}
                      </select>
                    </label>
                    <p className="muted">
                      Đánh dấu đã khắc phục yêu cầu PASS mới hơn báo cáo phát hiện và cùng module.
                    </p>
                  </>
                )}
                <Button disabled={busy}>
                  <LockKeyhole size={16} />
                  {busy ? 'Đang xử lý…' : 'Xác nhận'}
                </Button>
              </form>
            )}
          </Modal>
        )}
      </div>
    </Localized>
  );
}
