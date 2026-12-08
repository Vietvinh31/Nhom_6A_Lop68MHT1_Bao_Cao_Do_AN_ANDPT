'use client';
import { Localized, LanguageToggle } from '../../../packages/ui/i18n';
import { ThemeToggle } from '../../../packages/ui/theme';
import { MovieForm } from './movie-form';
import { SecurityCenter } from './security-center';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  Clapperboard,
  MonitorPlay,
  Mail,
  Ticket,
  ShieldCheck,
  KeyRound,
  Users,
  ScrollText,
  Search,
  ChevronDown,
  ChevronRight,
  Plus,
  Check,
  X,
  Play,
  Clock,
  Eye,
  HardDrive,
  LogOut,
  Menu,
  LoaderCircle,
  Upload,
  RefreshCw,
  Copy,
  Download,
  Trash2,
  Pencil,
  Info,
  ExternalLink,
  LockKeyhole,
  Film,
} from 'lucide-react';
import { Logo } from '../../../packages/ui/brand';
import { Auth } from '../../../packages/ui/auth';
import { uploadVideo } from '../../../packages/ui/upload';
import { DrmCenter } from './drm-center';
import { Button } from '../../../packages/ui/button';
import { Modal } from '../../../packages/ui/modal';
import { Player } from '../../../packages/ui/player';
import { api, date, labels } from '../../../packages/ui/api';
const navigation = [
  ['/', 'Tổng quan', LayoutDashboard],
  ['/movies', 'Quản lý phim', Clapperboard],
  ['/processing', 'Xử lý video', MonitorPlay],
  ['/requests', 'Yêu cầu mở khóa', Mail],
  ['/codes', 'Mã kích hoạt', Ticket],
  ['/entitlements', 'Quyền xem', ShieldCheck],
  ['/drm', 'DRM & License', KeyRound],
  ['/users', 'Người dùng', Users],
  ['/audit', 'Nhật ký bảo mật', ScrollText],
  ['/security/identity', 'Security Center', LockKeyhole],
] as const;
const routes: Record<string, string> = {
  '/movies': 'movies',
  '/processing': 'processing-jobs',
  '/requests': 'access-requests',
  '/codes': 'activation-codes',
  '/entitlements': 'entitlements',
  '/drm': 'drm',
  '/users': 'users',
  '/audit': 'audit-logs',
};
const actionLabels: Record<string, string> = {
  RESEARCH_COMPLETED: 'Hoàn tất kiểm thử bảo vệ video',
  INVESTIGATION_EVIDENCE_UPLOADED: 'Tải bằng chứng truy vết',
  INVESTIGATION_OPENED: 'Tạo hồ sơ truy vết',
  FINGERPRINT_REVOKED: 'Thu hồi bản video cá nhân hóa',
  FINGERPRINT_CREATED: 'Tạo bản video cá nhân hóa',
  DEVICE_REVOKED: 'Thu hồi thiết bị',
  LOGIN_SUCCESS: 'Đăng nhập thành công',
  LOGIN_DENIED: 'Đăng nhập bị từ chối',
  MFA_SUCCESS: 'Xác thực MFA thành công',
  AUTH_REGISTER: 'Người dùng mới đăng ký',
  VIDEO_UPLOADED: 'Video mới được tải lên',
  VIDEO_PACKAGED_CLEAR: 'Hoàn tất video không DRM',
  VIDEO_ENCRYPTED: 'Hoàn tất mã hóa video',
  VIDEO_VERIFIED: 'Đã kiểm tra video',
  MOVIE_CREATED: 'Tạo bộ phim mới',
  MOVIE_PUBLISHED: 'Phát hành bộ phim',
  MOVIE_UNPUBLISHED: 'Ẩn bộ phim',
  MOVIE_UPDATED: 'Cập nhật bộ phim',
  MOVIE_DELETED: 'Xóa mềm bộ phim',
  ACCESS_REQUEST: 'Yêu cầu mở khóa mới',
  REQUEST_APPROVED: 'Đã duyệt yêu cầu mở khóa',
  REQUEST_REJECTED: 'Đã từ chối yêu cầu',
  CODE_CREATED: 'Tạo mã kích hoạt',
  CODE_REDEEMED: 'Kích hoạt mã thành công',
  CODE_DISABLED: 'Vô hiệu hóa mã',
  ENTITLEMENT_GRANTED: 'Cấp quyền xem',
  ENTITLEMENT_REVOKED: 'Thu hồi quyền xem',
  USER_BLOCKED: 'Khóa tài khoản',
  USER_UNBLOCKED: 'Mở khóa tài khoản',
  SESSIONS_REVOKED: 'Thu hồi phiên đăng nhập',
  DRM_PROOF: 'Kiểm chứng mã hóa DRM',
};
const Badge = ({ value }: { value: string }) => (
  <Localized>
    {<span className={'badge ' + value.toLowerCase()}>{labels[value] || value}</span>}
  </Localized>
);
function Nothing({ text = 'Chưa có dữ liệu' }: { text?: string }) {
  return (
    <Localized>
      {
        <div className="empty compact">
          <ScrollText size={30} />
          <h3>{text}</h3>
          <p>Dữ liệu sẽ xuất hiện khi có hoạt động thực tế.</p>
        </div>
      }
    </Localized>
  );
}
function FormField({
  label,
  name,
  value,
  type = 'text',
  required = true,
  children,
}: {
  label: string;
  name: string;
  value?: any;
  type?: string;
  required?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <Localized>
      {
        <label>
          {label}
          {children ? (
            <select name={name} defaultValue={value} required={required}>
              {children}
            </select>
          ) : type === 'textarea' ? (
            <textarea name={name} defaultValue={value} required={required} rows={3} />
          ) : (
            <input name={name} type={type} defaultValue={value} required={required} />
          )}
        </label>
      }
    </Localized>
  );
}
export function AdminPortal() {
  const path = usePathname(),
    router = useRouter();
  const [user, setUser] = useState<any>(null),
    [ready, setReady] = useState(false),
    [loading, setLoading] = useState(true),
    [data, setData] = useState<any>(null),
    [movies, setMovies] = useState<any[]>([]),
    [users, setUsers] = useState<any[]>([]),
    [dashboard, setDashboard] = useState<any>(null),
    [search, setSearch] = useState(''),
    [status, setStatus] = useState(''),
    [toast, setToast] = useState(''),
    [uploadError, setUploadError] = useState(''),
    [error, setError] = useState(''),
    [modal, setModal] = useState<any>(null),
    [confirmation, setConfirmation] = useState<any>(null),
    [busy, setBusy] = useState(false),
    [selected, setSelected] = useState<string[]>([]),
    [days, setDays] = useState(7),
    [permanentCode, setPermanentCode] = useState(false),
    [mobile, setMobile] = useState(false),
    [profile, setProfile] = useState(false),
    [preview, setPreview] = useState<any>(null),
    [previewReady, setPreviewReady] = useState(false),
    [uploadProgress, setUploadProgress] = useState<number | null>(null);
  useEffect(() => {
    setUploadError('');
  }, [modal?.movie?.id]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false);
        setProfile(false);
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, []);
  const title = path.startsWith('/security')
    ? 'Security Center'
    : navigation.find((n) => n[0] === path)?.[1] || 'Quản trị';
  async function load() {
    setLoading(true);
    setError('');
    try {
      const [dash, m, u] = await Promise.all([
        api('/admin/dashboard'),
        api('/admin/movies'),
        api('/admin/users'),
      ]);
      setDashboard(dash);
      setMovies(m);
      setUsers(u);
      if (routes[path]) setData(await api('/admin/' + routes[path]));
      else setData(dash);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void api('/auth/me')
      .then((d) => {
        if (d.user.role === 'ADMIN' && !d.mfaRequired) setUser(d.user);
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (user) void load();
    setStatus('');
    setSelected([]);
    setMobile(false);
  }, [path, user]);
  useEffect(() => {
    if (path === '/processing' && user) {
      const timer = setInterval(() => {
        void api('/admin/processing-jobs')
          .then(setData)
          .catch(() => {});
      }, 4000);
      return () => clearInterval(timer);
    }
  }, [path, user]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(''), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  async function action(fn: () => Promise<any>, message = 'Đã cập nhật') {
    setBusy(true);
    try {
      const result = await fn();
      setToast(message);
      await load();
      return result;
    } catch (e: any) {
      setToast(e.message);
      throw e;
    } finally {
      setBusy(false);
    }
  }
  const ask = (title: string, fn: () => Promise<any>, message?: string) =>
    setConfirmation({ title, fn, message });
  async function signedIn() {
    const d = await api('/auth/me');
    if (d.user.role === 'ADMIN' && !d.mfaRequired) {
      setUser(d.user);
      router.push('/');
    }
  }
  if (!ready)
    return (
      <Localized>
        {
          <div className="loading-screen">
            <Logo />
            <LoaderCircle className="spin" />
          </div>
        }
      </Localized>
    );
  if (!user) return <Localized>{<Auth admin onSuccess={signedIn} />}</Localized>;
  const rows = (Array.isArray(data) ? data : []).filter(
    (r: any) => !search || JSON.stringify(r).toLowerCase().includes(search.toLowerCase()),
  );
  const review = (ids: string[], approved: boolean) => {
    if (approved)
      ask(
        `Duyệt ${ids.length} yêu cầu trong ${days} ngày?`,
        () => api('/admin/access-requests/review', { ids, approved, days }),
        'Đã cấp quyền xem',
      );
    else setModal({ type: 'reject', ids });
  };
  const requestsTable = (items: any[], compact = false) => (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {!compact && (
              <th>
                <input
                  type="checkbox"
                  aria-label="Chọn tất cả yêu cầu chờ"
                  checked={
                    items.filter((r) => r.status === 'PENDING').length > 0 &&
                    items
                      .filter((r) => r.status === 'PENDING')
                      .every((r) => selected.includes(r.id))
                  }
                  onChange={(e) =>
                    setSelected(
                      e.target.checked
                        ? items.filter((r) => r.status === 'PENDING').map((r) => r.id)
                        : [],
                    )
                  }
                />
              </th>
            )}
            <th>Người dùng</th>
            <th>Nội dung yêu cầu</th>
            <th>Thời gian</th>
            <th>Trạng thái</th>
            <th>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id}>
              {!compact && (
                <td>
                  <input
                    type="checkbox"
                    aria-label={'Chọn ' + r.user.email}
                    disabled={r.status !== 'PENDING'}
                    checked={selected.includes(r.id)}
                    onChange={(e) =>
                      setSelected(
                        e.target.checked
                          ? [...selected, r.id]
                          : selected.filter((id) => id !== r.id),
                      )
                    }
                  />
                </td>
              )}
              <td>
                <div className="table-user">
                  <span className="avatar small-avatar">{r.user.name[0]}</span>
                  <span>{r.user.email}</span>
                </div>
              </td>
              <td>
                <strong>{r.movie.title}</strong>
                <small>Toàn bộ bộ phim</small>
              </td>
              <td>{date(r.createdAt)}</td>
              <td>
                <Badge value={r.status} />
              </td>
              <td>
                <div className="table-actions">
                  {r.status === 'PENDING' ? (
                    <>
                      <Button size="sm" onClick={() => review([r.id], true)}>
                        <Check size={15} />
                        Duyệt
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={'Từ chối ' + r.user.email}
                        onClick={() => review([r.id], false)}
                      >
                        <X size={16} />
                      </Button>
                    </>
                  ) : (
                    <span className="muted">{r.reason || 'Đã xử lý'}</span>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <Nothing text="Không có yêu cầu phù hợp" />}
    </div>
  );
  return (
    <Localized>
      {
        <div className="app-shell admin-shell">
          <aside id="admin-menu" className={'sidebar admin-sidebar ' + (mobile ? 'open' : '')}>
            <Link className="admin-logo" href="/">
              <Logo />
              <span>STUDIO</span>
            </Link>
            <div className="admin-mobile-menu-header">
              <span>Menu quản trị</span>
              <button
                className="icon-button"
                aria-label="Đóng menu"
                onClick={() => setMobile(false)}
              >
                <X size={20} />
              </button>
            </div>
            <nav>
              {navigation.map(([href, label, Icon]) => (
                <Link
                  key={href}
                  href={href}
                  className={
                    path === href || (href.startsWith('/security') && path.startsWith('/security'))
                      ? 'active'
                      : ''
                  }
                >
                  <Icon size={21} />
                  {label}
                  {href === '/requests' && dashboard?.pending > 0 && (
                    <span className="nav-count">{dashboard.pending}</span>
                  )}
                </Link>
              ))}
            </nav>
            <div className="storage-info">
              <div>
                <HardDrive size={22} />
                <span>
                  Dung lượng video<b>{((dashboard?.bytes || 0) / 1024 / 1024).toFixed(1)} MB</b>
                </span>
              </div>

              <p>Video lưu trong kho riêng tư</p>
            </div>
          </aside>
          {mobile && (
            <button
              className="mobile-shade"
              onClick={() => setMobile(false)}
              aria-label="Đóng lớp phủ menu"
            />
          )}
          <header className="admin-topbar">
            <LanguageToggle />
            <ThemeToggle />
            <button
              className="icon-button mobile-toggle"
              aria-label="Mở menu"
              aria-controls="admin-menu"
              aria-expanded={mobile}
              onClick={() => setMobile(!mobile)}
            >
              <Menu />
            </button>
            {[
              '/movies',
              '/processing',
              '/requests',
              '/codes',
              '/entitlements',
              '/users',
              '/audit',
              '/drm',
            ].includes(path) ? (
              <div className="search-box">
                <Search size={20} />
                <input
                  placeholder="Tìm trong dữ liệu đang hiển thị…"
                  aria-label="Tìm kiếm quản trị"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            ) : (
              <span className="admin-context-label">Không gian quản trị</span>
            )}
            <button className="profile-button" onClick={() => setProfile(!profile)}>
              <span className="avatar admin-avatar">A</span>
              <span>
                {user.name || 'Quản trị viên'}
                <small>Quản trị viên</small>
              </span>
              <ChevronDown size={17} />
            </button>
            {profile && (
              <div className="profile-dropdown">
                <a href="http://localhost:3000" target="_blank" rel="noreferrer">
                  <ExternalLink size={17} />
                  Cổng người dùng
                </a>
                <button
                  onClick={async () => {
                    await api('/auth/logout', {});
                    setUser(null);
                  }}
                >
                  <LogOut size={17} />
                  Đăng xuất
                </button>
              </div>
            )}
          </header>
          <main className="admin-main">
            <div className="admin-page-heading">
              <div>
                <div className="breadcrumb">
                  ComNgon Studio <ChevronRight size={13} /> {title}
                </div>
                <h1>{path === '/' ? 'Tổng quan' : title}</h1>
                <p>
                  {path === '/'
                    ? 'Tổng quan hoạt động và bảo vệ nội dung trên ComNgon.'
                    : (
                        {
                          '/movies': 'Tạo, quản lý và phát hành những câu chuyện mới.',
                          '/processing': 'Theo dõi chuyển mã, đóng gói và mã hóa video.',
                          '/requests': 'Quyền truy cập bắt đầu từ sự phê duyệt của bạn.',
                          '/codes': 'Mở khóa toàn bộ phim bằng mã hoặc QR an toàn.',
                          '/entitlements': 'Kiểm soát ai được xem, nội dung nào và trong bao lâu.',
                          '/drm':
                            'Hiểu quy trình bảo vệ, kiểm chứng mã hóa và theo dõi cấp phép giải mã.',
                          '/users': 'Quản lý tài khoản và phiên đăng nhập.',
                          '/audit': 'Theo dõi hoạt động và đối chiếu mã watermark.',
                        } as any
                      )[path]}
                </p>
              </div>
              <div className="heading-actions">
                <Button variant="outline" size="sm" onClick={load}>
                  <RefreshCw size={16} /> Làm mới
                </Button>
                {path === '/movies' && (
                  <Button onClick={() => setModal({ type: 'movie' })}>
                    <Plus size={18} />
                    Thêm phim
                  </Button>
                )}
                {path === '/codes' && (
                  <Button
                    onClick={() => {
                      setPermanentCode(false);
                      setModal({ type: 'code' });
                    }}
                  >
                    <Plus size={18} />
                    Tạo mã
                  </Button>
                )}
                {path === '/entitlements' && (
                  <Button onClick={() => setModal({ type: 'right' })}>
                    <Plus size={18} />
                    Cấp quyền
                  </Button>
                )}
              </div>
            </div>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {loading ? (
              <div className="skeleton-grid">
                <div className="skeleton hero-skeleton" />
                {[1, 2, 3, 4].map((n) => (
                  <div className="skeleton" key={n} />
                ))}
              </div>
            ) : (
              <>
                {path.startsWith('/security') && (
                  <SecurityCenter path={path} movies={movies} users={users} />
                )}
                {path === '/' && dashboard && (
                  <>
                    <div className="stat-grid">
                      {[
                        [Users, 'Người dùng', dashboard.users, 'blue'],
                        [Play, 'Bộ phim', dashboard.movies, 'orange'],
                        [LockKeyhole, 'Chờ mở khóa', dashboard.pending, 'red'],
                        [Eye, 'Phiên xem / 7 ngày', dashboard.playbacks, 'green'],
                      ].map(([Icon, label, value, color]: any) => (
                        <div key={label} className={'stat-card ' + color}>
                          <span className="stat-icon">
                            <Icon size={27} />
                          </span>
                          <div>
                            <span>{label}</span>
                            <b>{value.toLocaleString('vi-VN')}</b>
                            {label === 'Bộ phim' && (
                              <small>{dashboard.episodes} tập trong thư viện</small>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <nav className="admin-quick-actions" aria-label="Thao tác nhanh">
                      <Link href="/movies">
                        <Plus size={18} /> Quản lý và thêm phim
                      </Link>
                      <Link href="/requests">
                        <Mail size={18} /> Duyệt yêu cầu <b>{dashboard.pending}</b>
                      </Link>
                      <Link href="/drm">
                        <ShieldCheck size={18} /> Kiểm chứng DRM
                      </Link>
                    </nav>
                    <div className="admin-dashboard-grid">
                      <div className="dashboard-main">
                        <div className="chart-row">
                          <section className="panel chart-panel">
                            <div className="section-title">
                              <h3>Phiên xem trong 7 ngày</h3>
                              <span className="chart-key">
                                <i />
                                Phiên xem
                              </span>
                            </div>
                            <ViewsChart data={dashboard.views} />
                          </section>
                          <section className="panel rights-chart">
                            <h3>Tình trạng quyền xem</h3>
                            <div className="donut-layout">
                              <div
                                className="donut"
                                style={{
                                  background: `conic-gradient(#ff973b 0 ${(dashboard.usersWithAccess / Math.max(dashboard.users, 1)) * 100}%, #ffe2ae 0 ${((dashboard.usersWithAccess + dashboard.usersPending) / Math.max(dashboard.users, 1)) * 100}%, #343946 0)`,
                                }}
                              >
                                <div>
                                  <strong>{dashboard.users}</strong>
                                  <span>người dùng</span>
                                </div>
                              </div>
                              <div className="chart-legend">
                                <span>
                                  <i className="orange-dot" /> Đang có quyền{' '}
                                  <b>{dashboard.usersWithAccess}</b>
                                </span>
                                <span>
                                  <i className="cream-dot" /> Chờ duyệt{' '}
                                  <b>{dashboard.usersPending}</b>
                                </span>
                                <span>
                                  <i className="gray-dot" /> Chưa có quyền{' '}
                                  <b>
                                    {dashboard.users -
                                      dashboard.usersWithAccess -
                                      dashboard.usersPending}
                                  </b>
                                </span>
                              </div>
                            </div>
                            <p className="muted">
                              Phân nhóm theo người dùng; ưu tiên quyền đang hoạt động.
                            </p>
                          </section>
                        </div>
                        <section className="panel request-panel">
                          <div className="section-title">
                            <h3>
                              <Mail size={22} /> Yêu cầu mở khóa gần đây{' '}
                              {dashboard.pending > 0 && (
                                <span className="nav-count">{dashboard.pending}</span>
                              )}
                            </h3>
                            <Link href="/requests">
                              Xem tất cả <ChevronRight size={15} />
                            </Link>
                          </div>
                          {requestsTable(dashboard.requests, true)}
                        </section>
                      </div>
                      <aside className="dashboard-rail">
                        <section className="panel">
                          <div className="section-title">
                            <h3>
                              <MonitorPlay size={21} /> Xử lý video
                            </h3>
                            <Link href="/processing">
                              Xem tất cả <ChevronRight size={15} />
                            </Link>
                          </div>
                          {dashboard.jobs.length ? (
                            dashboard.jobs.map((j: any) => (
                              <div className="job-mini" key={j.id}>
                                <img src={j.asset.episode.movie.poster} alt="" />
                                <div>
                                  <strong>{j.asset.episode.movie.title}</strong>
                                  <span>{j.asset.episode.title}</span>
                                  <div className="job-mini-status">
                                    <Badge value={j.status} />
                                    <small>{j.progress}%</small>
                                  </div>
                                  {j.status !== 'COMPLETED' && (
                                    <progress value={j.progress} max={100} />
                                  )}
                                </div>
                              </div>
                            ))
                          ) : (
                            <Nothing />
                          )}
                        </section>
                        <section className="panel activity-panel">
                          <div className="section-title">
                            <h3>
                              <Clock size={21} /> Hoạt động gần đây
                            </h3>
                            <Link href="/audit" aria-label="Xem nhật ký bảo mật">
                              <ChevronRight size={18} />
                            </Link>
                          </div>
                          <div className="activity-list">
                            {dashboard.auditLogs.slice(0, 4).map((l: any) => (
                              <div key={l.id}>
                                <span className="activity-icon tone-0">
                                  <ScrollText size={18} />
                                </span>
                                <section>
                                  <strong>{actionLabels[l.action] || l.action}</strong>
                                  <p>{date(l.createdAt)}</p>
                                  <small>
                                    {l.action === 'DRM_PROOF'
                                      ? 'Đã chạy đối chứng mã hóa. Xem kết quả chi tiết trong Nhật ký bảo mật.'
                                      : l.detail || 'Đã ghi nhận trong nhật ký bảo mật'}
                                  </small>
                                </section>
                              </div>
                            ))}
                          </div>
                        </section>
                      </aside>
                    </div>
                    <div className="admin-bottom-note">
                      <ShieldCheck size={15} /> Hệ thống kiểm tra quyền trên từng yêu cầu media và
                      license.{' '}
                      <span>
                        {dashboard.licenses} license thành công · {dashboard.denied} bị từ chối
                      </span>
                    </div>
                  </>
                )}
                {path === '/movies' && (
                  <>
                    <div className="toolbar">
                      <span>{rows.length} bộ phim trong thư viện</span>
                      <div className="chips">
                        <button
                          className={'chip ' + (!status ? 'active' : '')}
                          onClick={() => setStatus('')}
                        >
                          Tất cả
                        </button>
                        <button
                          className={'chip ' + (status === 'published' ? 'active' : '')}
                          onClick={() => setStatus('published')}
                        >
                          Đã phát hành
                        </button>
                        <button
                          className={'chip ' + (status === 'draft' ? 'active' : '')}
                          onClick={() => setStatus('draft')}
                        >
                          Bản nháp
                        </button>
                      </div>
                    </div>
                    <div className="admin-movie-grid">
                      {rows
                        .filter(
                          (m) => !status || (status === 'published' ? m.published : !m.published),
                        )
                        .map((m) => (
                          <article className="panel admin-movie" key={m.id}>
                            <div
                              className="admin-movie-art"
                              style={{ backgroundImage: `url(${m.backdrop})` }}
                            >
                              <Badge value={m.published ? 'ACTIVE' : 'Bản nháp'} />
                              {m.demo && <span className="demo-tag">DEMO</span>}
                              <h2>{m.title}</h2>
                            </div>
                            <div className="admin-movie-info">
                              <p>
                                {m.year} · {m.kind === 'SERIES' ? 'Phim bộ' : 'Phim lẻ'} ·{' '}
                                {m.episodes.length} tập ·{' '}
                                {m.drmEnabled === false ? 'Không DRM' : 'Có DRM'}
                              </p>
                              <div className="table-actions">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setModal({ type: 'episodes', movie: m })}
                                >
                                  <Film size={15} />
                                  Các tập & upload
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label={'Sửa ' + m.title}
                                  onClick={() => setModal({ type: 'movie', movie: m })}
                                >
                                  <Pencil size={15} />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="icon"
                                  aria-label={'Xóa ' + m.title}
                                  onClick={() =>
                                    ask(`Xóa mềm “${m.title}”?`, () =>
                                      api('/admin/movies/' + m.id + '/delete', {}),
                                    )
                                  }
                                >
                                  <Trash2 size={15} />
                                </Button>
                              </div>
                              <button
                                className={'publish-button ' + (m.published ? 'published' : '')}
                                onClick={() =>
                                  ask(`${m.published ? 'Ẩn' : 'Phát hành'} “${m.title}”?`, () =>
                                    api('/admin/movies/' + m.id + '/publish', {
                                      published: !m.published,
                                    }),
                                  )
                                }
                              >
                                {m.published ? <Eye size={16} /> : <Upload size={16} />}{' '}
                                {m.published ? 'Đã phát hành · Nhấn để ẩn' : 'Kiểm tra & phát hành'}
                              </button>
                            </div>
                          </article>
                        ))}
                    </div>
                  </>
                )}
                {path === '/processing' && (
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Nội dung</th>
                          <th>Trạng thái</th>
                          <th>Tiến độ</th>
                          <th>Kiểm tra</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((j) => (
                          <tr key={j.id}>
                            <td>
                              <div className="table-movie">
                                <img src={j.asset.episode.movie.poster} alt="" />
                                <div>
                                  <strong>{j.asset.episode.movie.title}</strong>
                                  <small>{j.asset.episode.title}</small>
                                </div>
                              </div>
                            </td>
                            <td>
                              <Badge value={j.status} />
                              {j.error && <small className="error-text">{j.error}</small>}
                            </td>
                            <td>
                              <div className="progress-cell">
                                <progress value={j.progress} max={100} />
                                <span>{j.progress}%</span>
                              </div>
                            </td>
                            <td>
                              {j.asset.verifiedAt ? (
                                <span className="success-text">
                                  <Check size={16} />
                                  Đã kiểm tra
                                </span>
                              ) : (
                                'Chưa kiểm tra'
                              )}
                            </td>
                            <td>
                              {j.status === 'FAILED' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    void action(
                                      () => api('/admin/processing-jobs/' + j.id + '/retry', {}),
                                      'Đã đưa lại vào hàng đợi',
                                    ).catch(() => {})
                                  }
                                >
                                  <RefreshCw size={15} />
                                  Thử lại
                                </Button>
                              ) : j.status === 'COMPLETED' ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setPreview({
                                      episodeId: j.asset.episodeId,
                                      assetId: j.asset.id,
                                      title: j.asset.episode.title,
                                    });
                                    setPreviewReady(false);
                                  }}
                                >
                                  <Play size={15} />
                                  Preview video
                                </Button>
                              ) : (
                                <span className="muted">Worker đang xử lý</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!rows.length && <Nothing text="Chưa có tác vụ video" />}
                  </div>
                )}
                {path === '/requests' && (
                  <section className="panel">
                    <div className="toolbar">
                      <div className="chips">
                        {[
                          ['', 'Tất cả'],
                          ['PENDING', 'Chờ duyệt'],
                          ['APPROVED', 'Đã duyệt'],
                          ['REJECTED', 'Từ chối'],
                        ].map(([v, l]) => (
                          <button
                            className={'chip ' + (status === v ? 'active' : '')}
                            key={v}
                            onClick={() => setStatus(v)}
                          >
                            {l}
                          </button>
                        ))}
                      </div>
                      <div className="table-actions">
                        <label className="inline-label">
                          Thời hạn{' '}
                          <input
                            type="number"
                            min={1}
                            max={365}
                            value={days}
                            onChange={(e) => setDays(Number(e.target.value))}
                          />{' '}
                          ngày
                        </label>
                        <Button
                          size="sm"
                          disabled={!selected.length}
                          onClick={() => review(selected, true)}
                        >
                          <Check size={15} />
                          Duyệt ({selected.length})
                        </Button>
                      </div>
                    </div>
                    {requestsTable(rows.filter((r) => !status || r.status === status))}
                  </section>
                )}
                {path === '/codes' && (
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Mã định danh</th>
                          <th>Bộ phim</th>
                          <th>Lượt dùng</th>
                          <th>Hạn của mã</th>
                          <th>Quyền xem</th>
                          <th>Trạng thái / Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <code>••••••{c.hint}</code>
                            </td>
                            <td>{c.movie.title}</td>
                            <td>
                              {c.uses} / {c.maxUses}
                              <small>
                                {c.redemptions.map((r: any) => r.user.email).join(', ')}
                              </small>
                            </td>
                            <td>{c.expiresAt === null ? 'Không hết hạn' : date(c.expiresAt)}</td>
                            <td>
                              {c.entitlementDays === null
                                ? 'Vĩnh viễn'
                                : `${c.entitlementDays} ngày`}
                            </td>
                            <td>
                              {c.disabledAt ? (
                                <Badge value="REVOKED" />
                              ) : c.expiresAt !== null && new Date(c.expiresAt) < new Date() ? (
                                <Badge value="EXPIRED" />
                              ) : (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() =>
                                    ask('Vô hiệu hóa mã này? Quyền đã cấp vẫn giữ nguyên.', () =>
                                      api('/admin/activation-codes/' + c.id + '/disable', {}),
                                    )
                                  }
                                >
                                  Vô hiệu hóa
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!rows.length && <Nothing text="Chưa tạo mã kích hoạt" />}
                  </div>
                )}
                {path === '/entitlements' && (
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Người dùng</th>
                          <th>Bộ phim</th>
                          <th>Nguồn cấp</th>
                          <th>Thời hạn</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td>{r.user.email}</td>
                            <td>{r.movie.title}</td>
                            <td>
                              <span className="source-tag">{r.sourceType}</span>
                            </td>
                            <td>{r.expiresAt === null ? 'Vĩnh viễn' : date(r.expiresAt)}</td>
                            <td>
                              <Badge
                                value={
                                  r.revokedAt
                                    ? 'REVOKED'
                                    : r.expiresAt !== null && new Date(r.expiresAt) <= new Date()
                                      ? 'EXPIRED'
                                      : 'ACTIVE'
                                }
                              />
                            </td>
                            <td>
                              <div className="table-actions">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setModal({ type: 'right', right: r })}
                                >
                                  Gia hạn
                                </Button>
                                {!r.revokedAt && (
                                  <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() =>
                                      ask(
                                        'Thu hồi quyền xem và các phiên đang hoạt động?',
                                        () => api('/admin/entitlements/' + r.id + '/revoke', {}),
                                        'Đã thu hồi quyền',
                                      )
                                    }
                                  >
                                    Thu hồi
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!rows.length && <Nothing text="Chưa có quyền xem được cấp" />}
                  </div>
                )}
                {path === '/drm' && data && (
                  <DrmCenter
                    data={data}
                    search={search}
                    onPreview={(episode) => {
                      setPreview(episode);
                      setPreviewReady(false);
                    }}
                  />
                )}
                {path === '/users' && (
                  <div className="panel table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Tài khoản</th>
                          <th>Vai trò</th>
                          <th>Ngày tạo</th>
                          <th>Trạng thái</th>
                          <th>Thao tác</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((u) => (
                          <tr key={u.id}>
                            <td>
                              <div className="table-user">
                                <span className="avatar small-avatar">{u.name[0]}</span>
                                <div>
                                  <strong>{u.name}</strong>
                                  <small>{u.email}</small>
                                </div>
                              </div>
                            </td>
                            <td>
                              <span className="source-tag">{u.role}</span>
                            </td>
                            <td>{date(u.createdAt)}</td>
                            <td>
                              <Badge value={u.blocked ? 'REVOKED' : 'ACTIVE'} />
                            </td>
                            <td>
                              <div className="table-actions">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={u.id === user.id}
                                  onClick={() =>
                                    ask(
                                      `${u.blocked ? 'Mở khóa' : 'Khóa'} tài khoản ${u.email}?`,
                                      () =>
                                        api('/admin/users/' + u.id + '/block', {
                                          blocked: !u.blocked,
                                        }),
                                    )
                                  }
                                >
                                  {u.blocked ? 'Mở khóa' : 'Khóa'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    ask(`Thu hồi tất cả phiên của ${u.email}?`, () =>
                                      api('/admin/users/' + u.id + '/revoke-sessions', {}),
                                    )
                                  }
                                >
                                  Thu hồi phiên
                                </Button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {path === '/audit' && data && (
                  <>
                    <form
                      className="panel trace-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          setData(await api('/admin/audit-logs?q=' + encodeURIComponent(search)));
                        } catch (e: any) {
                          setToast(e.message);
                        }
                      }}
                    >
                      <KeyRound size={24} />
                      <div>
                        <strong>Tra cứu mã watermark</strong>
                        <p>Đối chiếu mã CN-… với tài khoản và phiên xem.</p>
                      </div>
                      <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="CN-… hoặc loại hoạt động"
                        aria-label="Mã watermark"
                      />
                      <Button>Tra cứu</Button>
                    </form>
                    <section className="panel table-wrap spaced">
                      <div className="section-title">
                        <h3>Phiên xem & watermark</h3>
                      </div>
                      <table>
                        <thead>
                          <tr>
                            <th>Mã watermark</th>
                            <th>Người dùng</th>
                            <th>Nội dung</th>
                            <th>Bắt đầu</th>
                            <th>Trạng thái</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.sessions.map((p: any) => (
                            <tr key={p.id}>
                              <td>
                                <code>{p.watermark}</code>
                              </td>
                              <td>{p.user.email}</td>
                              <td>
                                {p.episode.movie.title}
                                <small>
                                  {p.episode.title}
                                  {p.preview ? ' · Preview Admin' : ''}
                                </small>
                              </td>
                              <td>{date(p.createdAt)}</td>
                              <td>
                                <Badge
                                  value={
                                    p.revokedAt
                                      ? 'REVOKED'
                                      : new Date(p.expiresAt) <= new Date()
                                        ? 'EXPIRED'
                                        : 'ACTIVE'
                                  }
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                      {!data.sessions.length && <Nothing />}
                    </section>
                    <section className="panel table-wrap spaced">
                      <div className="section-title">
                        <h3>Nhật ký hệ thống</h3>
                      </div>
                      <table>
                        <thead>
                          <tr>
                            <th>Thời gian</th>
                            <th>Hoạt động</th>
                            <th>Người thực hiện</th>
                            <th>Đối tượng / Chi tiết</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.logs.map((l: any) => (
                            <tr key={l.id}>
                              <td>{date(l.createdAt)}</td>
                              <td>
                                {actionLabels[l.action] || l.action}
                                <small>{l.action}</small>
                              </td>
                              <td>
                                <code>{l.actorId || 'Worker / System'}</code>
                              </td>
                              <td>
                                <code>{l.targetId || '—'}</code>
                                <small>{l.detail}</small>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </section>
                  </>
                )}
              </>
            )}
            <footer className="admin-footer">
              <span>ComNgon Studio © 2026</span>
              <span>
                <ShieldCheck size={14} /> RBAC · Entitlements · ClearKey
              </span>
            </footer>
          </main>
          {toast && (
            <div className="toast" role="status">
              <Info size={18} />
              {toast}
              <button onClick={() => setToast('')} aria-label="Đóng thông báo">
                <X size={16} />
              </button>
            </div>
          )}
          {confirmation && (
            <Modal title="Xác nhận thao tác" onClose={() => !busy && setConfirmation(null)}>
              <p className="confirm-text">{confirmation.title}</p>
              <div className="modal-actions">
                <Button variant="outline" disabled={busy} onClick={() => setConfirmation(null)}>
                  Hủy
                </Button>
                <Button
                  disabled={busy}
                  onClick={async () => {
                    try {
                      await action(confirmation.fn, confirmation.message);
                      setConfirmation(null);
                      setSelected([]);
                    } catch {
                      setConfirmation(null);
                    }
                  }}
                >
                  {busy ? <LoaderCircle size={18} className="spin" /> : <Check size={18} />}Xác nhận
                </Button>
              </div>
            </Modal>
          )}
          {preview && (
            <Modal
              wide
              title={'Kiểm tra video · ' + preview.title}
              onClose={() => setPreview(null)}
            >
              <Player episodeId={preview.episodeId} preview onReady={() => setPreviewReady(true)} />
              {preview.assetId && (
                <div className="modal-actions">
                  <p className="muted">
                    Phát video để kiểm tra hình ảnh và âm thanh trước khi xác nhận.
                  </p>
                  <Button
                    disabled={!previewReady || busy}
                    onClick={async () => {
                      try {
                        await action(
                          () => api('/admin/assets/' + preview.assetId + '/verify', {}),
                          'Đã xác nhận video đạt kiểm tra',
                        );
                        setPreview(null);
                      } catch {}
                    }}
                  >
                    <Check size={18} />
                    Xác nhận đạt kiểm tra
                  </Button>
                </div>
              )}
            </Modal>
          )}
          {modal && (
            <Modal
              wide={modal.type === 'episodes' || modal.type === 'movie'}
              title={
                modal.type === 'movie'
                  ? modal.movie
                    ? 'Chỉnh sửa phim'
                    : 'Thêm bộ phim'
                  : modal.type === 'episodes'
                    ? 'Quản lý tập · ' + modal.movie.title
                    : modal.type === 'code'
                      ? 'Tạo mã kích hoạt'
                      : modal.type === 'generated'
                        ? 'Mã kích hoạt đã sẵn sàng'
                        : modal.type === 'reject'
                          ? 'Từ chối yêu cầu'
                          : 'Cấp / gia hạn quyền xem'
              }
              onClose={() => !busy && setModal(null)}
            >
              {modal.type === 'movie' && (
                <MovieForm
                  movie={modal.movie}
                  busy={busy}
                  onSave={async (body) => {
                    try {
                      await action(
                        () =>
                          api('/admin/movies' + (modal.movie ? '/' + modal.movie.id : ''), body),
                        'Đã lưu bộ phim',
                      );
                      setModal(null);
                    } catch {}
                  }}
                />
              )}
              {modal.type === 'episodes' && (
                <>
                  {uploadError && (
                    <p className="error" role="alert">
                      {uploadError}
                    </p>
                  )}
                  <p className="muted">
                    Chọn MP4, MOV hoặc WebM, tối đa 500 MB. Video được lưu trong kho riêng rồi tự
                    động xử lý theo chế độ DRM đã chọn. Hệ thống tạo ảnh bìa và đoạn xem trước không
                    tiếng tối đa 8 giây. Kiểm tra Preview rồi phát hành: phim mới sẽ tự xuất hiện
                    trên banner trang chủ. Đoạn xem trước được công khai; bản phim đầy đủ vẫn cần
                    quyền xem.
                  </p>
                  {modal.movie.episodes.map((ep: any) => (
                    <div className="episode-admin" key={ep.id}>
                      <div>
                        <strong>
                          {ep.number}. {ep.title}
                        </strong>
                        <small>
                          Mùa {modal.movie.seasons.find((s: any) => s.id === ep.seasonId)?.number} ·{' '}
                          {ep.asset ? labels[ep.asset.status] : 'Chưa có video'} ·{' '}
                          {modal.movie.drmEnabled === false ? 'Không DRM' : 'Có DRM · ClearKey'}
                        </small>
                        {ep.asset?.previewCreatedAt && (
                          <small>
                            Banner đã tạo · {ep.asset.previewDuration} giây · Không tiếng
                          </small>
                        )}
                      </div>
                      {ep.asset ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={ep.asset.status !== 'READY'}
                          onClick={() => {
                            setPreview({ episodeId: ep.id, assetId: ep.asset.id, title: ep.title });
                            setPreviewReady(false);
                            setModal(null);
                          }}
                        >
                          <Play size={16} />
                          Preview
                        </Button>
                      ) : (
                        <label className="btn outline small upload-label">
                          <Upload size={16} />
                          Upload video
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            disabled={busy}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              setUploadError('');
                              if (file.size > 500 * 1024 * 1024) {
                                setUploadError('Tối đa 500 MB');
                                return;
                              }
                              setBusy(true);
                              setUploadProgress(0);
                              try {
                                const me = await api('/auth/me');
                                await uploadVideo(
                                  '/api/v1/admin/episodes/' + ep.id + '/upload',
                                  file,
                                  me.csrf,
                                  setUploadProgress,
                                );
                                setToast(
                                  'Đã lưu video và thông tin vào hệ thống. Đang chờ xử lý video và tạo banner.',
                                );
                                await load();
                                setModal(null);
                              } catch (e: any) {
                                setUploadError(e.message);
                              } finally {
                                setBusy(false);
                                setUploadProgress(null);
                              }
                            }}
                          />
                        </label>
                      )}
                    </div>
                  ))}
                  {uploadProgress !== null && (
                    <div className="progress-cell">
                      <progress max={100} value={uploadProgress} />
                      <span>
                        {uploadProgress === 100
                          ? 'Đã gửi file. Máy chủ đang lưu và tạo tác vụ…'
                          : `${uploadProgress}%`}
                      </span>
                    </div>
                  )}
                  <hr />
                  <h3>Thêm tập phim</h3>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const values = Object.fromEntries(new FormData(e.currentTarget));
                      try {
                        await action(
                          () => api('/admin/movies/' + modal.movie.id + '/episodes', values),
                          'Đã thêm tập',
                        );
                        const m = await api('/admin/movies');
                        setModal({ ...modal, movie: m.find((x: any) => x.id === modal.movie.id) });
                      } catch {}
                    }}
                  >
                    <div className="form-grid">
                      <FormField label="Mùa" name="seasonId">
                        {modal.movie.seasons.map((s: any) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                      </FormField>
                      <FormField
                        label="Số tập"
                        name="number"
                        type="number"
                        value={modal.movie.episodes.length + 1}
                      />
                    </div>
                    <FormField label="Tên tập" name="title" />
                    <Button disabled={busy}>
                      <Plus size={16} />
                      Thêm tập
                    </Button>
                  </form>
                  <hr />
                  <h3>Thêm mùa</h3>
                  <form
                    className="inline-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const values = Object.fromEntries(new FormData(e.currentTarget));
                      try {
                        await action(
                          () => api('/admin/movies/' + modal.movie.id + '/seasons', values),
                          'Đã thêm mùa',
                        );
                        const m = await api('/admin/movies');
                        setModal({ ...modal, movie: m.find((x: any) => x.id === modal.movie.id) });
                      } catch {}
                    }}
                  >
                    <FormField
                      label="Số mùa"
                      name="number"
                      type="number"
                      value={modal.movie.seasons.length + 1}
                    />
                    <FormField
                      label="Tên mùa"
                      name="title"
                      value={'Mùa ' + (modal.movie.seasons.length + 1)}
                    />
                    <Button disabled={busy}>Thêm</Button>
                  </form>
                </>
              )}
              {modal.type === 'code' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const values: any = Object.fromEntries(new FormData(e.currentTarget));
                    if (!values.targetUserId) delete values.targetUserId;
                    if (permanentCode) {
                      values.codeHours = null;
                      values.entitlementDays = null;
                    }
                    try {
                      const result = await action(
                        () => api('/admin/activation-codes', values),
                        'Đã tạo mã',
                      );
                      setModal({ type: 'generated', result });
                    } catch {}
                  }}
                >
                  <FormField label="Bộ phim" name="movieId">
                    {movies
                      .filter((m) => m.published)
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.title}
                        </option>
                      ))}
                  </FormField>
                  <div className="form-grid">
                    <FormField label="Số lượt tối đa" name="maxUses" type="number" value={1} />
                    <label>
                      Loại mã
                      <select
                        aria-label="Loại mã"
                        value={permanentCode ? 'permanent' : 'limited'}
                        onChange={(e) => setPermanentCode(e.target.value === 'permanent')}
                      >
                        <option value="limited">Có thời hạn</option>
                        <option value="permanent">Vĩnh viễn</option>
                      </select>
                    </label>
                    {!permanentCode && (
                      <FormField label="Hạn mã (giờ)" name="codeHours" type="number" value={24} />
                    )}
                    {!permanentCode && (
                      <FormField
                        label="Quyền xem (ngày)"
                        name="entitlementDays"
                        type="number"
                        value={7}
                      />
                    )}
                    <FormField label="Giới hạn người nhận" name="targetUserId" required={false}>
                      <option value="">Bất kỳ tài khoản nào</option>
                      {users
                        .filter((u) => u.role === 'USER')
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.email}
                          </option>
                        ))}
                    </FormField>
                  </div>
                  <p className="muted">
                    {permanentCode &&
                      'Mã không hết hạn và cấp quyền xem vĩnh viễn cho bộ phim đã chọn. Giới hạn lượt dùng vẫn áp dụng. '}
                    Mã chỉ hiển thị một lần sau khi tạo. QR không chứa khóa DRM.
                  </p>
                  <Button disabled={busy || !movies.some((m) => m.published)}>Tạo mã & QR</Button>
                </form>
              )}
              {modal.type === 'generated' && (
                <div className="generated-code">
                  <img src={modal.result.qr} alt="QR kích hoạt ComNgon" />
                  <p className="muted">Lưu mã ngay. Hệ thống chỉ lưu bản băm của mã.</p>
                  <code>{modal.result.code}</code>
                  <div className="modal-actions">
                    <Button
                      variant="outline"
                      onClick={() =>
                        void navigator.clipboard
                          .writeText(modal.result.code)
                          .then(() => setToast('Đã sao chép'))
                      }
                    >
                      <Copy size={17} />
                      Sao chép
                    </Button>
                    <a
                      className="btn primary"
                      href={modal.result.qr}
                      download="comngon-activation.png"
                    >
                      <Download size={17} />
                      Tải QR
                    </a>
                  </div>
                </div>
              )}
              {modal.type === 'right' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const values = Object.fromEntries(new FormData(e.currentTarget));
                    try {
                      await action(() => api('/admin/entitlements', values), 'Đã cấp quyền xem');
                      setModal(null);
                    } catch {}
                  }}
                >
                  <FormField label="Người dùng" name="userId" value={modal.right?.userId}>
                    {users
                      .filter((u) => u.role === 'USER')
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.email}
                        </option>
                      ))}
                  </FormField>
                  <FormField label="Bộ phim" name="movieId" value={modal.right?.movieId}>
                    {movies.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </FormField>
                  <FormField label="Số ngày cấp thêm" name="days" type="number" value={7} />
                  <p className="muted">
                    Quyền còn hiệu lực sẽ được gia hạn từ ngày hết hạn hiện tại.
                  </p>
                  <Button disabled={busy}>Cấp quyền</Button>
                </form>
              )}
              {modal.type === 'reject' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const reason = new FormData(e.currentTarget).get('reason');
                    try {
                      await action(
                        () =>
                          api('/admin/access-requests/review', {
                            ids: modal.ids,
                            approved: false,
                            reason,
                          }),
                        'Đã từ chối yêu cầu',
                      );
                      setModal(null);
                    } catch {}
                  }}
                >
                  <FormField label="Lý do từ chối" name="reason" type="textarea" />
                  <Button disabled={busy} variant="danger">
                    Xác nhận từ chối
                  </Button>
                </form>
              )}
            </Modal>
          )}
        </div>
      }
    </Localized>
  );
}
function ViewsChart({ data }: { data: any[] }) {
  const max = Math.max(4, ...data.map((d) => d.count));
  const points = data.map((d, i) => `${48 + i * 63},${155 - (d.count / max) * 120}`).join(' ');
  const area = `48,155 ${points} 426,155`;
  return (
    <Localized>
      {
        <svg
          className="views-chart"
          viewBox="0 0 460 190"
          role="img"
          aria-label="Số phiên xem trong 7 ngày gần đây"
        >
          <defs>
            <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f88c35" stopOpacity=".4" />
              <stop offset="100%" stopColor="#f88c35" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <line x1="48" x2="426" y1={155 - i * 40} y2={155 - i * 40} stroke="#303440" />
              <text x="34" y={159 - i * 40} fill="#9ca3af" fontSize="12" textAnchor="end">
                {Math.round((max * i) / 3)}
              </text>
            </g>
          ))}
          <polygon points={area} fill="url(#area)" />
          <polyline points={points} fill="none" stroke="#ff943c" strokeWidth="2.5" />
          {data.map((d, i) => (
            <g key={d.date}>
              <circle
                cx={48 + i * 63}
                cy={155 - (d.count / max) * 120}
                r="4"
                fill="#ff963e"
                stroke="#ffe5c7"
                strokeWidth="2"
              />
              <text x={48 + i * 63} y="181" textAnchor="middle" fill="#aeb2bf" fontSize="12">
                {d.date.slice(8)}/{d.date.slice(5, 7)}
              </text>
            </g>
          ))}
        </svg>
      }
    </Localized>
  );
}
