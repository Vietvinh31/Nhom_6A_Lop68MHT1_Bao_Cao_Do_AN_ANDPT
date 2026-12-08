'use client';
import { AccountSecurity } from '../../../packages/ui/account-security';
import { ActivationQR } from '../../../packages/ui/activation-qr';
import { Localized, LanguageToggle, useLanguage } from '../../../packages/ui/i18n';
import { useEffect, useState, useRef } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { CinemaHome } from './cinema-home';
import { CinemaNavigation } from './cinema-navigation';
import { ThemeToggle } from '../../../packages/ui/theme';
import { NotificationMenu } from './notification-menu';
import { MovieCard as Card } from './movie-card';
import Link from 'next/link';
import {
  Home,
  Compass,
  Heart,
  LockKeyhole,
  Unlock,
  Ticket,
  HelpCircle,
  Search,
  Bell,
  ChevronDown,
  Play,
  Info,
  Clock,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  QrCode,
  Send,
  Film,
  History,
  UserRound,
  LoaderCircle,
  Camera,
} from 'lucide-react';
import { Logo } from '../../../packages/ui/brand';
import { Button } from '../../../packages/ui/button';
import { Auth } from '../../../packages/ui/auth';
import { Modal } from '../../../packages/ui/modal';
import { Player } from '../../../packages/ui/player';
import { api, date, labels } from '../../../packages/ui/api';
const nav = [
  ['/', 'Trang chủ', Home],
  ['/explore', 'Khám phá', Compass],
  ['/favorites', 'Phim của tôi', Heart],
  ['/unlocked', 'Phim đã mở khóa', Unlock],
  ['/requests', 'Yêu cầu của tôi', Ticket],
] as const;
const english: Record<string, string> = {
  'Trang chủ': 'Home',
  'Khám phá': 'Explore',
  'Phim của tôi': 'My list',
  'Phim đã mở khóa': 'Unlocked films',
  'Yêu cầu của tôi': 'My requests',
  'Nhập mã kích hoạt': 'Activate a code',
  'Lịch sử xem': 'Watch history',
  'Trợ giúp': 'Help',
  'Phim nổi bật': 'Featured films',
  'Mới trên ComNgon': 'New on ComNgon',
  'Xem tất cả': 'View all',
  'Chi tiết phim': 'Film details',
  'Xem ngay': 'Watch now',
  'Chào buổi tối,': 'Welcome back,',
  'Không gian điện ảnh của riêng bạn.': 'Your own space for cinema.',
  'Tài khoản': 'Account',
  'Thông báo': 'Notifications',
  'Đăng xuất': 'Sign out',
};
function Status({ value }: { value: string }) {
  return (
    <Localized>
      {
        <span className={'badge ' + value.toLowerCase()}>
          {value === 'ACTIVE' && <Unlock size={11} />} {labels[value] || value}
        </span>
      }
    </Localized>
  );
}
function Empty({
  text = 'Chưa có nội dung ở đây.',
  detail = 'Khám phá và chọn một bộ phim để bắt đầu.',
}: {
  text?: string;
  detail?: string;
}) {
  return (
    <Localized>
      {
        <div className="empty">
          <Film size={34} />
          <h3>{text}</h3>
          <p>{detail}</p>
          <Link href="/explore" className="btn outline">
            Khám phá phim
          </Link>
        </div>
      }
    </Localized>
  );
}
export function UserPortal() {
  const path = usePathname(),
    router = useRouter();
  const params = useSearchParams();
  const queryKey = params.toString();
  const [user, setUser] = useState<any>(null),
    [authReady, setAuthReady] = useState(false),
    [loading, setLoading] = useState(true),
    [movies, setMovies] = useState<any[]>([]),
    [bannerMovies, setBannerMovies] = useState<any[]>([]),
    [requests, setRequests] = useState<any[]>([]),
    [notifications, setNotifications] = useState<any[]>([]),
    [history, setHistory] = useState<any[]>([]),
    [detail, setDetail] = useState<any>(null),
    [toast, setToast] = useState(''),
    [error, setError] = useState(''),
    [search, setSearch] = useState(''),
    [genre, setGenre] = useState(''),
    [kind, setKind] = useState(''),
    [sort, setSort] = useState('featured'),
    [mobile, setMobile] = useState(false),
    [scrolled, setScrolled] = useState(false),
    [profile, setProfile] = useState(false),
    [qr, setQr] = useState(false),
    [scannedCode, setScannedCode] = useState(''),
    [watch, setWatch] = useState<any>(null);
  const lang = useLanguage();
  const searchRef = useRef<HTMLInputElement>(null);
  const t = (s: string) => (lang === 'en' ? english[s] || s : s);
  const authMode = path.slice(1);
  const authPage = ['login', 'register', 'forgot', 'reset'].includes(authMode);
  useEffect(() => {
    const updateHeader = () => setScrolled(window.scrollY > 24);
    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
    return () => window.removeEventListener('scroll', updateHeader);
  }, []);
  async function load() {
    setError('');
    setLoading(true);
    try {
      const data = await api('/movies?limit=100');
      setMovies(data.items);
      if (path === '/') {
        const banners = await api('/home/featured');
        setBannerMovies(banners);
        setMovies([
          ...new Map([...banners, ...data.items].map((movie: any) => [movie.id, movie])).values(),
        ]);
      }
      if (user) {
        const [r, n, h] = await Promise.all([
          api('/access-requests'),
          api('/notifications'),
          api('/history'),
        ]);
        setRequests(r);
        setNotifications(n);
        setHistory(h);
      }
      if (path.startsWith('/movies/')) setDetail(await api('/movies/' + path.split('/')[2]));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    void api('/auth/me')
      .then((d) => setUser(d.mfaRequired ? null : d.user))
      .catch(() => {})
      .finally(() => setAuthReady(true));
    const listener = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
  useEffect(() => {
    if (authReady && !authPage) void load();
    setMobile(false);
    setWatch(null);
    setProfile(false);
  }, [path, user, authReady]);
  useEffect(() => {
    if (path !== '/' || !authReady) return;
    let cancelled = false;
    let inFlight = false;
    const refresh = async () => {
      if (document.hidden || inFlight) return;
      inFlight = true;
      try {
        const [banners, catalog] = await Promise.all([
          api('/home/featured'),
          api('/movies?limit=100'),
        ]);
        if (!cancelled) {
          setBannerMovies(banners);
          setMovies([
            ...new Map(
              [...banners, ...catalog.items].map((movie: any) => [movie.id, movie]),
            ).values(),
          ]);
        }
      } catch {
        /* Keep the current catalog while a connection is unavailable. */
      } finally {
        inFlight = false;
      }
    };
    const timer = window.setInterval(() => void refresh(), 30000);
    const wake = () => {
      void refresh();
    };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [path, authReady, user?.id]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(''), 4500);
      return () => clearTimeout(id);
    }
  }, [toast]);
  useEffect(() => {
    const query = new URLSearchParams(queryKey);
    setKind(query.get('kind') || '');
    setGenre(query.get('genre') || '');
    setSort(query.get('sort') || 'featured');
    setMobile(false);
    setProfile(false);
  }, [queryKey]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false);
        setProfile(false);
      }
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  const updateFilter = (key: string, value: string) => {
    const query = new URLSearchParams(queryKey);
    if (value) query.set(key, value);
    else query.delete(key);
    router.push('/explore?' + query.toString(), { scroll: false });
  };
  async function action(fn: () => Promise<any>, message: string) {
    try {
      await fn();
      setToast(message);
      await load();
    } catch (e: any) {
      setToast(e.message);
    }
  }
  async function loggedIn() {
    const data = await api('/auth/me');
    setUser(data.user);
    router.push('/');
  }
  const requireUser = () => {
    if (!user) {
      router.push('/login');
      return false;
    }
    return true;
  };
  if (authPage) return <Localized>{<Auth mode={authMode} onSuccess={loggedIn} />}</Localized>;
  const unlocked = movies.filter((m) => m.access === 'ACTIVE');
  const filtered = movies
    .filter(
      (m) =>
        (m.title + ' ' + m.cast + ' ' + m.genres.join(' '))
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (!genre || m.genres.includes(genre)) &&
        (!kind || m.kind === kind),
    )
    .sort((a, b) =>
      sort === 'title'
        ? a.title.localeCompare(b.title)
        : sort === 'new'
          ? new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          : sort === 'popular'
            ? b.viewCount - a.viewCount
            : 0,
    );
  const genres = [...new Set(movies.flatMap((m) => m.genres))] as string[];
  return (
    <Localized>
      {
        <div className="app-shell cinema-shell">
          <header className={`topbar${scrolled ? ' is-scrolled' : ''}`}>
            <button
              className="icon-button mobile-toggle"
              onClick={() => setMobile(!mobile)}
              aria-label="Mở menu"
              aria-expanded={mobile}
              aria-controls="viewer-menu"
            >
              <Menu />
            </button>
            <Link href="/" className="top-logo">
              <Logo />
            </Link>
            <CinemaNavigation />
            <div className="search-box">
              <Search size={20} />
              <input
                ref={searchRef}
                placeholder={
                  lang === 'vi'
                    ? 'Tìm kiếm phim, thể loại, câu chuyện bạn yêu…'
                    : 'Search films, genres and stories…'
                }
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (path !== '/explore') router.push('/explore');
                }}
                aria-label="Tìm kiếm phim"
              />
              <kbd>Ctrl K</kbd>
            </div>
            <LanguageToggle />
            <ThemeToggle />
            <NotificationMenu
              key={user?.id || 'guest'}
              signedIn={!!user}
              items={notifications}
              onUpdate={setNotifications}
              onOpen={() => {
                setProfile(false);
                setMobile(false);
              }}
            />
            {user ? (
              <button
                className="profile-button"
                aria-label="Tài khoản"
                aria-expanded={profile}
                aria-controls="viewer-account-menu"
                onClick={() => setProfile(!profile)}
              >
                <span className="avatar">{user.name.slice(0, 1)}</span>
                <span>
                  {user.name}
                  <small>Thành viên ComNgon</small>
                </span>
                <ChevronDown size={16} />
              </button>
            ) : (
              <Link className="btn primary small" href="/login">
                Đăng nhập
              </Link>
            )}
            {profile && (
              <div className="profile-dropdown" id="viewer-account-menu">
                <Link href="/account">
                  <UserRound size={17} /> {t('Tài khoản')}
                </Link>
                <Link href="/unlocked">
                  <Unlock size={17} /> Phim đã mở khóa
                </Link>
                <Link href="/activate">
                  <Ticket size={17} /> Nhập mã kích hoạt
                </Link>
                <Link href="/requests">
                  <Ticket size={17} /> Yêu cầu của tôi
                </Link>
                <Link href="/history">
                  <History size={17} /> {t('Lịch sử xem')}
                </Link>
                <button
                  onClick={() =>
                    action(async () => {
                      await api('/auth/logout', {});
                      setUser(null);
                      router.push('/login');
                    }, 'Đã đăng xuất')
                  }
                >
                  <LogOut size={17} /> {t('Đăng xuất')}
                </button>
              </div>
            )}
          </header>
          <aside
            id="viewer-menu"
            aria-label="Menu người xem"
            className={'sidebar ' + (mobile ? 'open' : '')}
          >
            <div className="drawer-heading">
              <strong>Menu</strong>
              <button
                className="icon-button"
                aria-label="Đóng menu"
                onClick={() => setMobile(false)}
              >
                <X size={22} />
              </button>
            </div>
            <nav>
              {nav.map(([href, label, Icon]) => (
                <Link href={href} key={href} className={path === href ? 'active' : ''}>
                  <Icon size={21} />
                  {t(label)}
                  {href === '/requests' &&
                    requests.filter((r) => r.status === 'PENDING').length > 0 && (
                      <span className="nav-count">
                        {requests.filter((r) => r.status === 'PENDING').length}
                      </span>
                    )}
                </Link>
              ))}
              <div className="nav-divider" />
              <Link href="/activate" className={path === '/activate' ? 'active' : ''}>
                <Ticket size={21} />
                {t('Nhập mã kích hoạt')}
              </Link>
              <Link href="/history" className={path === '/history' ? 'active' : ''}>
                <Clock size={21} />
                {t('Lịch sử xem')}
              </Link>
              <Link href="/help" className={path === '/help' ? 'active' : ''}>
                <HelpCircle size={21} />
                {t('Trợ giúp')}
              </Link>
            </nav>
            <div className="sidebar-bottom">
              <div className="bowl-mark">
                <Logo compact />
              </div>
              <strong>
                Một chút phim.
                <br />
                Một chút chill.
              </strong>
              <p>
                Để mỗi ngày đều có
                <br />
                một câu chuyện hay.
              </p>
              <span>
                <ShieldCheck size={14} /> Kiểm soát quyền xem · Hỗ trợ ClearKey DRM
              </span>
            </div>
          </aside>
          {mobile && (
            <button
              className="mobile-shade"
              aria-label="Đóng lớp phủ menu"
              onClick={() => setMobile(false)}
            />
          )}
          <main className="user-main">
            {error && (
              <div className="error">
                {error}
                <Button variant="outline" size="sm" onClick={load}>
                  Thử lại
                </Button>
              </div>
            )}
            {loading ? (
              <div className="skeleton-grid">
                <div className="skeleton hero-skeleton" />
                {[1, 2, 3, 4, 5, 6].map((x) => (
                  <div className="skeleton" key={x} />
                ))}
              </div>
            ) : (
              <>
                {path === '/' && (
                  <CinemaHome
                    movies={movies}
                    bannerMovies={bannerMovies}
                    history={history}
                    onFavorite={(movie) => {
                      if (requireUser())
                        void action(
                          () => api('/favorites/' + movie.id, {}),
                          'Đã cập nhật danh sách yêu thích',
                        );
                    }}
                  />
                )}
                {path === '/explore' && (
                  <>
                    <div className="page-heading">
                      <span className="eyebrow">TÌM CÂU CHUYỆN CỦA BẠN</span>
                      <h1>Khám phá điện ảnh</h1>
                      <p>Từ những chuyến phiêu lưu đến những khoảnh khắc bình dị.</p>
                    </div>
                    <div className="filters">
                      <button
                        className={!genre ? 'chip active' : 'chip'}
                        onClick={() => updateFilter('genre', '')}
                      >
                        Tất cả thể loại
                      </button>
                      {genres.map((g) => (
                        <button
                          key={g}
                          className={genre === g ? 'chip active' : 'chip'}
                          onClick={() => updateFilter('genre', g)}
                        >
                          {g}
                        </button>
                      ))}
                      <select
                        value={kind}
                        onChange={(e) => updateFilter('kind', e.target.value)}
                        aria-label="Loại phim"
                      >
                        <option value="">Tất cả phim</option>
                        <option value="SERIES">Phim bộ</option>
                        <option value="MOVIE">Phim lẻ</option>
                      </select>
                      <select
                        value={sort}
                        onChange={(e) => updateFilter('sort', e.target.value)}
                        aria-label="Sắp xếp"
                      >
                        <option value="featured">Nổi bật</option>
                        <option value="new">Mới nhất</option>
                        <option value="popular">Xem nhiều nhất</option>
                        <option value="title">Tên A–Z</option>
                      </select>
                    </div>
                    <p className="result-count">
                      {filtered.length} bộ phim {search && `cho “${search}”`}
                    </p>
                    {filtered.length ? (
                      <div className="explore-grid">
                        {filtered.map((m) => (
                          <Card key={m.id} movie={m} />
                        ))}
                      </div>
                    ) : (
                      <Empty
                        text="Chưa tìm thấy bộ phim phù hợp"
                        detail="Thử một tên phim hoặc thể loại khác."
                      />
                    )}
                  </>
                )}
                {path.startsWith('/movies/') && detail && (
                  <>
                    <div
                      className="detail-hero"
                      style={{ backgroundImage: `url(${detail.backdrop})` }}
                    >
                      <div />
                      <Link className="back-link" href="/explore">
                        Khám phá / {detail.title}
                      </Link>
                      <section>
                        <span className="hero-label">COMNGON ORIGINAL COLLECTION · DEMO</span>
                        <h1>{detail.title}</h1>
                        <p className="original-title">{detail.originalTitle}</p>
                        <div className="hero-meta">
                          {detail.year} <i /> {detail.country} <i /> {detail.genres.join(' · ')}{' '}
                          <span className="quality">HD</span>
                        </div>
                        <p>{detail.description}</p>
                        <Status value={detail.access} />
                        {detail.access === 'ACTIVE' && detail.expiresAt === null && (
                          <span className="expires">Quyền xem vĩnh viễn</span>
                        )}
                        {detail.expiresAt && (
                          <span className="expires"> Có quyền đến {date(detail.expiresAt)}</span>
                        )}
                        <div className="hero-buttons">
                          {detail.access === 'ACTIVE' ? (
                            <Button
                              onClick={() => setWatch(detail.episodes[0])}
                              disabled={!detail.episodes.length}
                            >
                              <Play size={18} /> Xem ngay
                            </Button>
                          ) : (
                            <Button
                              onClick={() =>
                                requireUser() &&
                                action(
                                  () => api('/access-requests', { movieId: detail.id }),
                                  'Đã gửi yêu cầu mở khóa',
                                )
                              }
                              disabled={detail.access === 'PENDING'}
                            >
                              <Unlock size={18} />
                              {detail.access === 'PENDING'
                                ? 'Đang chờ phê duyệt'
                                : 'Yêu cầu mở khóa'}
                            </Button>
                          )}
                          <Button
                            variant="outline"
                            onClick={() =>
                              requireUser() &&
                              action(
                                () => api('/favorites/' + detail.id, {}),
                                'Đã cập nhật danh sách',
                              )
                            }
                          >
                            <Heart size={18} fill={detail.favorite ? 'currentColor' : 'none'} />
                            Yêu thích
                          </Button>
                          {detail.access !== 'ACTIVE' && (
                            <>
                              <a href="#unlock-movie" className="btn outline">
                                <Ticket size={18} />
                                Nhập mã
                              </a>
                              <Button
                                variant="outline"
                                onClick={() => requireUser() && setQr(true)}
                              >
                                <QrCode size={18} />
                                Đọc QR mở khóa phim
                              </Button>
                            </>
                          )}
                        </div>
                      </section>
                    </div>
                    {detail.access !== 'ACTIVE' && (
                      <section id="unlock-movie" className="panel locked-movie">
                        <LockKeyhole size={28} />
                        <div>
                          <h2>Phim đang khóa</h2>
                          <p>
                            Nhập mã kích hoạt dành cho {detail.title}, hoặc gửi yêu cầu mở khóa ở
                            trên.
                          </p>
                          {user ? (
                            <Activation
                              scannedCode={scannedCode}
                              movieId={detail.id}
                              onDone={() => {
                                void load();
                              }}
                            />
                          ) : (
                            <Link href="/login" className="btn primary">
                              Đăng nhập để mở khóa
                            </Link>
                          )}
                        </div>
                      </section>
                    )}
                    <div className="detail-body">
                      <section>
                        <div className="section-title">
                          <h2>
                            <Film size={23} />
                            Danh sách tập
                          </h2>
                        </div>
                        <div className="episode-list">
                          {detail.episodes.map((e: any) => (
                            <button
                              key={e.id}
                              disabled={detail.access !== 'ACTIVE'}
                              onClick={() => setWatch(e)}
                            >
                              <span>{String(e.number).padStart(2, '0')}</span>
                              <div>
                                <strong>{e.title}</strong>
                                <small>
                                  {Math.round(e.asset?.duration || 0)} giây · HD · Video demo
                                </small>
                              </div>
                              {detail.access === 'ACTIVE' ? (
                                <Play size={20} />
                              ) : (
                                <LockKeyhole size={20} />
                              )}
                            </button>
                          ))}
                        </div>
                        {!detail.episodes.length && (
                          <p className="muted">Chưa có tập được phát hành.</p>
                        )}
                      </section>
                      <aside className="panel">
                        <h3>Thông tin phim</h3>
                        <dl>
                          <dt>Thể loại</dt>
                          <dd>{detail.genres.join(', ')}</dd>
                          <dt>Quốc gia</dt>
                          <dd>{detail.country}</dd>
                          <dt>Diễn viên / Nội dung</dt>
                          <dd>{detail.cast}</dd>
                          <dt>Định dạng</dt>
                          <dd>MPEG-DASH · AES-128 CENC</dd>
                        </dl>
                        <p className="muted">
                          Tên phim và hình ảnh thuộc bộ sưu tập minh họa. Video là clip thử nghiệm
                          tự tạo để kiểm thử DRM.
                        </p>
                        {detail.trailer && (
                          <a
                            href={detail.trailer}
                            target="_blank"
                            rel="noreferrer"
                            className="btn outline"
                          >
                            <Play size={16} /> Xem trailer
                          </a>
                        )}
                      </aside>
                    </div>
                  </>
                )}
                {['/favorites', '/unlocked'].includes(path) && (
                  <>
                    <div className="page-heading">
                      <span className="eyebrow">DÀNH RIÊNG CHO BẠN</span>
                      <h1>{t(path === '/favorites' ? 'Phim của tôi' : 'Phim đã mở khóa')}</h1>
                      <p>
                        {path === '/favorites'
                          ? 'Lưu lại những câu chuyện bạn muốn khám phá.'
                          : 'Các bộ phim bạn đang có quyền thưởng thức.'}
                      </p>
                    </div>
                    {(path === '/favorites' ? movies.filter((m) => m.favorite) : unlocked)
                      .length ? (
                      <div className="explore-grid">
                        {(path === '/favorites' ? movies.filter((m) => m.favorite) : unlocked).map(
                          (m) => (
                            <Card key={m.id} movie={m} />
                          ),
                        )}
                      </div>
                    ) : (
                      <Empty />
                    )}
                  </>
                )}
                {path === '/requests' && (
                  <>
                    <div className="page-heading">
                      <h1>Yêu cầu của tôi</h1>
                      <p>Theo dõi yêu cầu mở khóa và phản hồi từ quản trị viên.</p>
                    </div>
                    {requests.length ? (
                      <div className="panel table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>Bộ phim</th>
                              <th>Ngày yêu cầu</th>
                              <th>Trạng thái</th>
                              <th>Phản hồi</th>
                            </tr>
                          </thead>
                          <tbody>
                            {requests.map((r) => (
                              <tr key={r.id}>
                                <td>
                                  <Link href={'/movies/' + r.movie.id} className="table-movie">
                                    <img src={r.movie.poster} alt="" />
                                    {r.movie.title}
                                  </Link>
                                </td>
                                <td>{date(r.createdAt)}</td>
                                <td>
                                  <Status value={r.status} />
                                </td>
                                <td>{r.reason || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <Empty text="Bạn chưa có yêu cầu mở khóa" />
                    )}
                  </>
                )}
                {path === '/activate' && (
                  <>
                    <div className="page-heading">
                      <span className="eyebrow">MỞ KHÓA TRẢI NGHIỆM MỚI</span>
                      <h1>Một chiếc mã. Cả một câu chuyện.</h1>
                      <p>Nhập mã từ quản trị viên để mở khóa toàn bộ bộ phim.</p>
                    </div>
                    <div className="activate-layout">
                      <section className="panel activate-card">
                        <span className="large-icon">
                          <Ticket size={35} />
                        </span>
                        <h2>Nhập mã kích hoạt</h2>
                        <p>Mã có dạng COMNGON-… và không chứa khóa giải mã.</p>
                        <Activation
                          scannedCode={scannedCode}
                          onDone={() => {
                            setToast('Mở khóa thành công!');
                            void load();
                          }}
                        />
                        <div className="divider">
                          <span>hoặc</span>
                        </div>
                        <Button
                          variant="outline"
                          className="full"
                          onClick={() => requireUser() && setQr(true)}
                        >
                          <Camera size={19} />
                          Đọc QR mở khóa phim
                        </Button>
                      </section>
                      <section className="activate-info">
                        <h2>Google Authenticator dùng để làm gì?</h2>
                        <p>
                          Xác thực tài khoản bằng mã 6 số. Bật Authenticator không thay cho việc
                          được Admin cấp quyền xem phim.
                        </p>
                        <Link className="btn outline" href="/account#account-mfa">
                          Thiết lập Authenticator
                        </Link>
                        <h2>Bắt đầu chỉ với vài bước</h2>
                        {[
                          [
                            'Nhận mã của bạn',
                            'Quản trị viên cung cấp mã hoặc QR dành cho bộ phim.',
                          ],
                          [
                            'Kích hoạt an toàn',
                            'Hệ thống kiểm tra hạn dùng, số lượt và người nhận.',
                          ],
                          ['Thưởng thức trọn bộ', 'Quyền xem áp dụng cho tất cả tập đã phát hành.'],
                        ].map(([a, b], i) => (
                          <div key={a}>
                            <span>{i + 1}</span>
                            <section>
                              <h3>{a}</h3>
                              <p>{b}</p>
                            </section>
                          </div>
                        ))}
                      </section>
                    </div>
                  </>
                )}
                {path === '/history' && (
                  <>
                    <div className="page-heading">
                      <h1>Lịch sử xem</h1>
                      <p>Tiếp tục hành trình từ nơi bạn dừng lại.</p>
                    </div>
                    {history.length ? (
                      <div className="history-list">
                        {history.map((h) => (
                          <Link
                            key={h.episodeId}
                            href={'/movies/' + h.episode.movieId}
                            className="continue-card panel"
                          >
                            <img src={h.episode.movie.poster} alt="" />
                            <div>
                              <h3>{h.episode.movie.title}</h3>
                              <p>{h.episode.title}</p>
                              <progress value={h.position} max={h.duration || 1} />
                              <small>
                                {Math.round(h.position)} / {Math.round(h.duration)} giây ·{' '}
                                {date(h.updatedAt)}
                              </small>
                            </div>
                            <Play />
                          </Link>
                        ))}
                      </div>
                    ) : (
                      <Empty text="Chưa có lịch sử xem" />
                    )}
                  </>
                )}
                {path === '/notifications' && (
                  <>
                    <div className="page-heading section-title">
                      <div>
                        <h1>Thông báo</h1>
                        <p>Cập nhật mới nhất dành cho bạn.</p>
                      </div>
                      <Button
                        variant="outline"
                        onClick={() =>
                          action(() => api('/notifications/read', {}), 'Đã đọc tất cả')
                        }
                      >
                        Đánh dấu đã đọc
                      </Button>
                    </div>
                    {notifications.length ? (
                      <div className="notification-list">
                        {notifications.map((n) => (
                          <div
                            className={'panel notification ' + (!n.readAt ? 'unread' : '')}
                            key={n.id}
                          >
                            <span className="large-icon">
                              <Bell size={21} />
                            </span>
                            <div>
                              <h3>{n.title}</h3>
                              <p>{n.message}</p>
                              <small>{date(n.createdAt)}</small>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <Empty text="Chưa có thông báo" />
                    )}
                  </>
                )}
                {path === '/account' && (
                  <>
                    {user && (
                      <section className="account-library">
                        <h2>Thư viện của bạn</h2>
                        <div>
                          <Link href="/unlocked">
                            <Unlock size={20} />
                            <strong>{unlocked.length}</strong> Phim đã mở khóa
                          </Link>
                          <Link href="/favorites">
                            <Heart size={20} /> Phim của tôi
                          </Link>
                          <Link href="/activate">
                            <Ticket size={20} /> Nhập mã kích hoạt / QR
                          </Link>
                          <Link href="/requests">
                            <Clock size={20} /> Yêu cầu của tôi
                          </Link>
                        </div>
                      </section>
                    )}
                    <Account
                      user={user}
                      onUpdate={async () => setUser((await api('/auth/me')).user)}
                      notify={setToast}
                    />
                  </>
                )}
                {path === '/help' && (
                  <>
                    <div className="page-heading">
                      <span className="eyebrow">LUÔN Ở ĐÂY ĐỂ GIÚP BẠN</span>
                      <h1>Mọi điều bạn cần biết</h1>
                      <p>ComNgon là đồ án nghiên cứu nền tảng xem phim an toàn.</p>
                    </div>
                    <div className="help-grid">
                      {[
                        [
                          'Làm sao để xem phim?',
                          'Đăng ký tài khoản, chọn phim và gửi yêu cầu. Sau khi quản trị viên duyệt, bạn có thể xem tất cả các tập đã phát hành trong thời hạn quyền xem.',
                        ],
                        [
                          'Tôi có mã hoặc QR',
                          'Mở mục Nhập mã kích hoạt → Đọc QR mở khóa phim. Chọn bật camera hoặc ảnh QR, điền mã rồi xác nhận kích hoạt. QR Authenticator nằm ở Tài khoản và chỉ dùng để bảo vệ đăng nhập.',
                        ],
                        [
                          'Quyền xem hết hạn thì sao?',
                          'Bạn có thể gửi yêu cầu mới. Khi hết hạn hoặc bị thu hồi, hệ thống sẽ từ chối phiên phát, media và license mới.',
                        ],
                        [
                          'Bảo vệ nội dung như thế nào?',
                          'Video được mã hóa AES-128 CENC. ClearKey chỉ được cấp sau khi kiểm tra tài khoản, quyền xem, phiên và KID. Watermark sử dụng mã phiên giả danh.',
                        ],
                        [
                          'ClearKey có chống sao chép tuyệt đối?',
                          'Không. Đây là DRM cho nghiên cứu; khóa đã trích xuất và nội dung đã giải mã không thể thu hồi. Watermark overlay có thể bị xóa, không phải bằng chứng pháp lý.',
                        ],
                        [
                          'Nội dung demo',
                          'Tên phim là minh họa. Video thử nghiệm tự tạo dài 12 giây. Quản trị viên có thể thêm phim, upload video được phép sử dụng, kiểm tra và phát hành sau.',
                        ],
                      ].map(([a, b]) => (
                        <section className="panel" key={a}>
                          <h3>{a}</h3>
                          <p>{b}</p>
                        </section>
                      ))}
                    </div>
                  </>
                )}
                {![
                  '/',
                  '/explore',
                  '/favorites',
                  '/unlocked',
                  '/requests',
                  '/activate',
                  '/history',
                  '/notifications',
                  '/account',
                  '/help',
                ].includes(path) &&
                  !path.startsWith('/movies/') && <Empty text="Không tìm thấy trang" />}
              </>
            )}
            <footer className="app-footer">
              <Logo />
              <span>Những câu chuyện hay, được bảo vệ trọn vẹn.</span>
              <nav aria-label="Liên kết hỗ trợ">
                <Link href="/activate">Nhập mã kích hoạt</Link>
                <Link href="/account">Tài khoản</Link>
                <Link href="/help">Trợ giúp & thông tin</Link>
              </nav>
            </footer>
          </main>
          {toast && (
            <div className="toast" role="status">
              <Info size={19} />
              {toast}
              <button aria-label="Đóng thông báo" onClick={() => setToast('')}>
                <X size={16} />
              </button>
            </div>
          )}
          {qr && (
            <Modal title="Đọc QR mở khóa phim" onClose={() => setQr(false)}>
              <ActivationQR
                onAuthenticator={() => {
                  setQr(false);
                  router.push('/account#account-mfa');
                }}
                onCode={(code) => {
                  setQr(false);
                  setScannedCode(code);
                  setToast('Đã đọc mã. Hãy xác nhận kích hoạt.');
                }}
              />
            </Modal>
          )}
          {watch && (
            <Modal title={watch.title} wide onClose={() => setWatch(null)}>
              <Player episodeId={watch.id} />
            </Modal>
          )}
        </div>
      }
    </Localized>
  );
}
function Activation({
  compact = false,
  movieId,
  scannedCode = '',
  onDone,
}: {
  compact?: boolean;
  movieId?: string;
  scannedCode?: string;
  onDone: () => void;
}) {
  const [code, setCode] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (scannedCode) setCode(scannedCode);
  }, [scannedCode]);
  useEffect(() => {
    const read = () => {
      const value = new URLSearchParams(location.hash.slice(1)).get('code');
      if (value) {
        setCode(value);
        window.history.replaceState(null, '', location.pathname);
      }
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  return (
    <Localized>
      {
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError('');
            try {
              await api('/activation-codes/redeem', { code, movieId });
              setCode('');
              onDone();
            } catch (e: any) {
              setError(e.message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className={compact ? 'activation-inline' : ''}>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Nhập mã COMNGON-…"
              aria-label="Mã kích hoạt"
              required
              minLength={10}
              maxLength={160}
            />
            <Button disabled={busy} className={compact ? '' : 'full'} aria-label="Kích hoạt">
              {busy ? (
                <LoaderCircle className="spin" size={18} />
              ) : compact ? (
                <Send size={18} />
              ) : (
                <>
                  <Unlock size={17} />
                  Kích hoạt ngay
                </>
              )}
            </Button>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
        </form>
      }
    </Localized>
  );
}
function Account({
  user,
  onUpdate,
  notify,
}: {
  user: any;
  onUpdate: () => Promise<void>;
  notify: (m: string) => void;
}) {
  const [sessions, setSessions] = useState<any[]>([]);
  useEffect(() => {
    void api('/auth/sessions')
      .then(setSessions)
      .catch(() => {});
  }, []);
  if (!user)
    return <Localized>{<Empty text="Vui lòng đăng nhập để quản lý tài khoản" />}</Localized>;
  return (
    <Localized>
      {
        <>
          <div className="page-heading">
            <h1>Tài khoản của bạn</h1>
            <p>Thông tin cá nhân và bảo mật phiên đăng nhập.</p>
          </div>
          <div className="account-grid">
            <section className="panel">
              <h2>Thông tin cá nhân</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await api('/auth/profile', { name: new FormData(e.currentTarget).get('name') });
                    await onUpdate();
                    notify('Đã cập nhật tên hiển thị');
                  } catch (e: any) {
                    notify(e.message);
                  }
                }}
              >
                <label>
                  Họ và tên
                  <input name="name" defaultValue={user.name} required minLength={2} />
                </label>
                <label>
                  Email
                  <input value={user.email} readOnly />
                </label>
                <Button>Lưu thay đổi</Button>
              </form>
              <Link href="/forgot" className="text-link">
                Đặt lại mật khẩu
              </Link>
            </section>
            <section className="panel">
              <h2>Phiên đăng nhập</h2>
              {sessions.map((s) => (
                <div className="session-row" key={s.id}>
                  <div>
                    <strong>Trình duyệt web</strong>
                    <p>{date(s.createdAt)}</p>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        await api('/auth/sessions/revoke', { id: s.id });
                        setSessions(sessions.filter((x) => x.id !== s.id));
                        notify('Đã thu hồi phiên');
                      } catch (e: any) {
                        notify(e.message);
                      }
                    }}
                  >
                    Thu hồi
                  </Button>
                </div>
              ))}
            </section>
            <AccountSecurity />
          </div>
        </>
      }
    </Localized>
  );
}
