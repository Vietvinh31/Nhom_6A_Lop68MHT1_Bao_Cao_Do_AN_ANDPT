'use client';
import { Localized, LanguageToggle } from './i18n';
import { ThemeToggle } from './theme';
import { useEffect, useState } from 'react';
import { Eye, EyeOff, Mail, LockKeyhole, ShieldCheck, UserRound, LoaderCircle } from 'lucide-react';
import { Logo } from './brand';
import { Button } from './button';
import { api } from './api';
export function Auth({
  admin = false,
  mode = 'login',
  onSuccess,
}: {
  admin?: boolean;
  mode?: string;
  onSuccess: () => void | Promise<void>;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [visible, setVisible] = useState(false),
    [mfa, setMfa] = useState(false),
    [qr, setQr] = useState('');
  const register = mode === 'register',
    forgot = mode === 'forgot',
    reset = mode === 'reset';
  async function challenge(result: any) {
    setMfa(true);
    if (result.mfaEnrollmentRequired) {
      const setup = await api('/auth/mfa/setup');
      setQr(setup.qr);
    } else setQr('');
  }
  useEffect(() => {
    if (mode !== 'login') return;
    void api('/auth/me')
      .then(async (result) => {
        if (result.mfaRequired && (!admin || result.user.role === 'ADMIN')) await challenge(result);
      })
      .catch(() => {});
  }, [admin, mode]);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (mfa) {
        await api('/auth/mfa', { code: data.code });
        await onSuccess();
      } else if (forgot) {
        const result = await api('/auth/forgot', { email: data.email });
        setMessage(result.message);
      } else if (reset) {
        await api('/auth/reset', {
          password: data.password,
          token: new URLSearchParams(location.search).get('token'),
        });
        setMessage('Mật khẩu đã đổi. Bạn có thể đăng nhập.');
      } else if (register) {
        await api('/auth/register', {
          email: data.email,
          password: data.password,
          name: data.name,
        });
        const result = await api('/auth/login', { email: data.email, password: data.password });
        if (result.mfaRequired) await challenge(result);
        else await onSuccess();
      } else {
        const result = await api('/auth/login', { email: data.email, password: data.password });
        if (admin && result.user.role !== 'ADMIN') {
          await api('/auth/logout', {});
          throw new Error('Tài khoản này không có quyền quản trị.');
        }
        if (result.mfaRequired) await challenge(result);
        else await onSuccess();
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Localized>
      {
        <div className="auth-page auth-simple">
          <div className="auth-art" aria-hidden="true">
            {['mountain', 'city', 'forest', 'stars', 'ocean', 'autumn', 'mountain', 'forest'].map(
              (p, i) => (
                <div key={i} style={{ backgroundImage: `url(/art/${p}.jpg)` }} />
              ),
            )}
          </div>
          <header className="auth-header">
            <a href="/" aria-label="ComNgon">
              <Logo />
            </a>
            <nav>
              <a href="/">Trang chủ</a>
              <a href="/explore?kind=SERIES">Phim bộ</a>
              <a href="/explore?kind=MOVIE">Phim lẻ</a>
            </nav>
            <div>
              <LanguageToggle />
              <ThemeToggle />
              <a className="btn outline" href="/login">
                Đăng nhập
              </a>
              {!admin && (
                <a className="btn primary" href="/register">
                  Đăng ký
                </a>
              )}
            </div>
          </header>
          <main className="auth-main">
            <section className="auth-intro">
              <span className="eyebrow">ĐIỆN ẢNH KHÔNG GIỚI HẠN CẢM XÚC</span>
              <h1>
                Những thước phim hay.
                <br />
                Những phút giây
                <br />
                <em>trọn vẹn.</em>
              </h1>
              <div className="orange-line" />
            </section>
            <section className="auth-card">
              <Logo compact />
              <span className="auth-wordmark">
                Com<b>Ngon</b>
              </span>
              <h2>
                {mfa
                  ? 'Xác thực hai bước'
                  : admin
                    ? 'Đăng nhập quản trị'
                    : register
                      ? 'Tạo tài khoản của bạn'
                      : forgot
                        ? 'Quên mật khẩu?'
                        : reset
                          ? 'Đặt lại mật khẩu'
                          : 'Mừng bạn trở lại'}
              </h2>
              <p>
                {mfa
                  ? 'Nhập mã 6 chữ số từ ứng dụng xác thực.'
                  : admin
                    ? 'Không gian quản lý ComNgon Streaming'
                    : register
                      ? 'Một thế giới điện ảnh đang chờ bạn.'
                      : 'Đăng nhập để tiếp tục câu chuyện của bạn.'}
              </p>
              {mfa && qr && (
                <figure className="mfa-setup">
                  <img src={qr} alt="QR thiết lập Google Authenticator" width={220} height={220} />
                  <figcaption>
                    Mở Google Authenticator trên điện thoại → dấu + → Quét mã QR. Sau đó nhập mã 6
                    số bên dưới.
                  </figcaption>
                </figure>
              )}
              <form onSubmit={submit}>
                {mfa ? (
                  <label>
                    Mã xác thực TOTP
                    <input
                      name="code"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      autoComplete="one-time-code"
                      placeholder="000 000"
                    />
                  </label>
                ) : (
                  <>
                    {register && (
                      <label className="input-icon">
                        <UserRound size={20} />
                        <input
                          name="name"
                          aria-label="Họ và tên"
                          placeholder="Họ và tên"
                          required
                          minLength={2}
                          autoComplete="name"
                        />
                      </label>
                    )}
                    {!reset && (
                      <label className="input-icon">
                        <Mail size={20} />
                        <input
                          name="email"
                          aria-label="Email"
                          type={register || forgot ? 'email' : 'text'}
                          placeholder={
                            register || forgot ? 'Địa chỉ email' : 'Tên đăng nhập hoặc email'
                          }
                          required
                          autoComplete={register || forgot ? 'email' : 'username'}
                        />
                      </label>
                    )}
                    {!forgot && (
                      <label className="input-icon">
                        <LockKeyhole size={20} />
                        <input
                          name="password"
                          aria-label="Mật khẩu"
                          type={visible ? 'text' : 'password'}
                          placeholder={
                            register || reset ? 'Mật khẩu (ít nhất 10 ký tự)' : 'Mật khẩu'
                          }
                          required
                          minLength={register || reset ? 10 : 1}
                          maxLength={128}
                          autoComplete={register || reset ? 'new-password' : 'current-password'}
                        />
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                          onClick={() => setVisible(!visible)}
                        >
                          {visible ? <Eye size={18} /> : <EyeOff size={18} />}
                        </button>
                      </label>
                    )}
                    {!register && !forgot && !reset && (
                      <div className="auth-options">
                        <span>
                          <ShieldCheck size={15} /> Phiên đăng nhập bảo mật
                        </span>
                        <a href="/forgot">Quên mật khẩu?</a>
                      </div>
                    )}
                  </>
                )}
                {error && (
                  <p className="error" role="alert">
                    {error}
                  </p>
                )}
                {message && (
                  <p className="success" role="status">
                    {message}
                  </p>
                )}
                <Button disabled={busy} className="full">
                  {busy && <LoaderCircle size={18} className="spin" />}
                  {mfa
                    ? 'Xác thực'
                    : register
                      ? 'Tạo tài khoản'
                      : forgot
                        ? 'Gửi hướng dẫn'
                        : reset
                          ? 'Lưu mật khẩu mới'
                          : 'Đăng nhập'}
                </Button>
              </form>
              {mfa && (
                <button
                  type="button"
                  className="btn ghost full"
                  onClick={async () => {
                    try {
                      await api('/auth/logout', {});
                      setMfa(false);
                      setQr('');
                      setError('');
                    } catch (e: any) {
                      setError(e.message);
                    }
                  }}
                >
                  Dùng tài khoản khác
                </button>
              )}
              <div className="divider">
                <span>{admin ? 'COMNGON ADMIN' : 'Mỗi bộ phim, một trải nghiệm'}</span>
              </div>
              <a
                className="btn outline full"
                href={
                  register || forgot || reset
                    ? '/login'
                    : admin
                      ? 'http://localhost:3000'
                      : '/register'
                }
              >
                <UserRound size={18} />
                {register || forgot || reset
                  ? 'Quay lại đăng nhập'
                  : admin
                    ? 'Về cổng người dùng'
                    : 'Đăng ký tài khoản'}
              </a>
            </section>
          </main>
          <footer className="auth-footer">
            © 2026 ComNgon. Đồ án nền tảng phim bảo vệ nội dung.
            <span>ClearKey DRM · Secure streaming</span>
          </footer>
        </div>
      }
    </Localized>
  );
}
