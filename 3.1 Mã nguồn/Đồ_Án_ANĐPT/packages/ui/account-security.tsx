'use client';
import { useEffect, useState } from 'react';
import { api, date } from './api';
import { Button } from './button';
import { Localized } from './i18n';
export function AccountSecurity() {
  const [devices, setDevices] = useState<any[]>([]),
    [qr, setQr] = useState(''),
    [message, setMessage] = useState(''),
    [enabled, setEnabled] = useState<boolean | null>(null),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void api('/auth/devices')
      .then(setDevices)
      .catch(() => {});
    void api('/auth/me')
      .then((r) => setEnabled(r.user.mfaEnabled))
      .catch(() => setMessage('Không tải được trạng thái MFA. Hãy tải lại trang.'));
  }, []);
  return (
    <Localized>
      <>
        <section className="panel" id="account-mfa">
          <h2>Xác thực hai bước · Google Authenticator</h2>
          <p className="muted">
            Quét QR trên màn hình bằng Google Authenticator để thiết lập một lần. Sau đó dùng mã 6
            số khi đăng nhập. MFA bảo vệ tài khoản; quyền xem phim vẫn do Admin cấp hoặc mã kích
            hoạt hợp lệ.
          </p>
          {enabled ? (
            <p className="success" role="status">
              Đã bật Authenticator. Dùng mã trong ứng dụng khi đăng nhập; không cần quét QR lại.
            </p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true);
                const data = new FormData(e.currentTarget);
                try {
                  if (qr) {
                    await api('/auth/mfa/confirm', { code: data.get('code') });
                    setQr('');
                    setEnabled(true);
                    setMessage('Đã bật MFA. Các phiên khác đã được thu hồi.');
                  } else {
                    const r = await api('/auth/mfa/enroll', { password: data.get('password') });
                    setQr(r.qr);
                    setMessage('Quét QR bằng Authenticator và nhập mã để xác nhận.');
                  }
                } catch (e: any) {
                  setMessage(e.message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              {qr ? (
                <>
                  <img className="security-qr" src={qr} alt="QR đăng ký MFA riêng tư" />
                  <label>
                    Mã xác thực
                    <input
                      name="code"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      autoComplete="one-time-code"
                      required
                    />
                  </label>
                </>
              ) : (
                <label>
                  Mật khẩu hiện tại
                  <input name="password" type="password" autoComplete="current-password" required />
                </label>
              )}
              <Button disabled={busy || enabled === null}>
                {qr ? 'Xác nhận MFA' : 'Hiện QR Authenticator'}
              </Button>
            </form>
          )}
          {message && <p role="status">{message}</p>}
        </section>
        <section className="panel">
          <h2>Thiết bị của bạn</h2>
          <p className="muted">Định danh trình duyệt bằng cookie, không phải dấu phần cứng.</p>
          {devices.map((d) => (
            <div className="session-row" key={d.id}>
              <div>
                <strong className="security-agent" title={d.label}>
                  {d.label}
                </strong>
                <p>{date(d.lastSeenAt)}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                disabled={!!d.revokedAt || busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await api('/auth/devices/revoke', { id: d.id });
                    setDevices(
                      devices.map((x) => (x.id === d.id ? { ...x, revokedAt: new Date() } : x)),
                    );
                    setMessage(
                      'Đã thu hồi thiết bị. Nếu đây là thiết bị hiện tại, hãy đăng nhập từ trình duyệt khác.',
                    );
                  } catch (e: any) {
                    setMessage(e.message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {d.revokedAt ? 'Đã thu hồi' : 'Thu hồi'}
              </Button>
            </div>
          ))}
        </section>
      </>
    </Localized>
  );
}
