'use client';
import { useEffect, useId, useRef, useState } from 'react';
import type { Html5Qrcode } from 'html5-qrcode';
import { Button } from './button';
import { Localized } from './i18n';
import { decodeQRImage } from './decode-qr-image';

function activationCode(value: string) {
  if (value.startsWith('otpauth:'))
    throw new Error(
      'Đây là QR Authenticator. Hãy quét bằng ứng dụng Google Authenticator trên điện thoại, không dùng để mở khóa phim.',
    );
  let code = value.trim();
  if (!code.startsWith('COMNGON-')) {
    try {
      const url = new URL(code);
      if (
        url.origin !== location.origin ||
        url.pathname !== '/activate' ||
        url.username ||
        url.password
      )
        throw new Error();
      code = new URLSearchParams(url.hash.slice(1)).get('code') || '';
    } catch {
      throw new Error('QR không phải mã kích hoạt của website ComNgon này.');
    }
  }
  if (!/^COMNGON-[A-Za-z0-9_-]{2,152}$/.test(code))
    throw new Error('QR không chứa mã ComNgon hợp lệ.');
  return code;
}

export function ActivationQR({
  onCode,
  onAuthenticator,
}: {
  onCode: (code: string) => void;
  onAuthenticator: () => void;
}) {
  const id = 'activation-qr-' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const container = useRef<HTMLDivElement>(null);
  const cameraHost = useRef<HTMLDivElement | null>(null);
  const scanner = useRef<Html5Qrcode | null>(null);
  const pending = useRef<Promise<void>>(Promise.resolve());
  const disposed = useRef(false),
    working = useRef(false),
    accepted = useRef(false);
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [running, setRunning] = useState(false),
    [code, setCode] = useState('');

  async function release() {
    const reader = scanner.current;
    scanner.current = null;
    // Keep the owned node: React clears container.current before effect cleanup.
    const stream = cameraHost.current?.querySelector('video')?.srcObject as MediaStream | null;
    try {
      if (reader?.isScanning) await reader.stop();
    } catch {
      /* Tracks are stopped below even if the modal DOM has been removed. */
    } finally {
      stream?.getTracks().forEach((track) => track.stop());
    }
    try {
      reader?.clear();
    } catch {
      /* The modal may already be unmounted. */
    }
    if (!disposed.current) setRunning(false);
    cameraHost.current = null;
  }
  useEffect(() => {
    disposed.current = false;
    return () => {
      disposed.current = true;
      // A permission prompt can resolve after closing the modal: stop that stream too.
      void pending.current.finally(() => release());
    };
  }, []);

  function run(task: () => Promise<void>) {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    setError('');
    pending.current = (async () => {
      try {
        await task();
      } catch (e: any) {
        if (!disposed.current)
          setError(e.message || 'Không đọc được QR. Hãy thử ảnh khác hoặc nhập mã thủ công.');
      } finally {
        if (disposed.current) await release();
        working.current = false;
        if (!disposed.current) setBusy(false);
      }
    })();
  }
  function receive(value: string) {
    if (disposed.current || accepted.current) return;
    try {
      const parsed = activationCode(value);
      accepted.current = true;
      setCode(parsed);
      setError('');
      // Do not stop during start(): wait for the library's state transition first.
      void pending.current.then(() => release());
    } catch (e: any) {
      setError(e.message);
    }
  }
  async function reader() {
    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
    if (disposed.current) return null;
    cameraHost.current = container.current;
    const instance = new Html5Qrcode(id, {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
    });
    scanner.current = instance;
    return instance;
  }
  function start() {
    run(async () => {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
        throw new Error('Camera cần HTTPS hoặc localhost. Bạn vẫn có thể đọc ảnh QR hoặc nhập mã.');
      await release();
      const instance = await reader();
      if (!instance) return;
      try {
        await instance.start(
          { facingMode: 'environment' },
          {
            fps: 8,
            qrbox: (w, h) => ({
              // The permission prompt may resolve after the modal is detached.
              // Keep the decoder's minimum valid until release() stops it.
              width: Math.max(50, Math.min(220, w * 0.7, h * 0.7)),
              height: Math.max(50, Math.min(220, w * 0.7, h * 0.7)),
            }),
          },
          receive,
          () => {},
        );
        if (!disposed.current) {
          setRunning(true);
          setError('');
        }
      } catch (e: any) {
        await release();
        const reason = String(e?.name || e);
        if (/NotAllowed|Permission|denied/i.test(reason))
          throw new Error(
            'Chưa được cấp quyền camera. Cho phép camera trong trình duyệt hoặc chọn ảnh QR.',
          );
        if (/NotFound|DevicesNotFound|Overconstrained/i.test(reason))
          throw new Error('Không tìm thấy camera phù hợp. Bạn có thể chọn ảnh QR.');
        if (/NotReadable|TrackStart/i.test(reason))
          throw new Error(
            'Camera đang bận hoặc không thể truy cập. Đóng ứng dụng đang dùng camera hoặc chọn ảnh QR.',
          );
        throw new Error('Không khởi động được bộ quét. Hãy thử lại hoặc chọn ảnh QR.');
      }
    });
  }
  function readFile(file?: File) {
    if (!file) return;
    run(async () => {
      if (
        !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024
      )
        throw new Error('Chọn ảnh PNG, JPEG hoặc WebP, tối đa 5 MB.');
      await release();
      if (disposed.current) return;
      let value: string;
      try {
        value = await decodeQRImage(file);
      } catch {
        throw new Error('Không tìm thấy QR trong ảnh. Chọn ảnh rõ nét có đủ bốn góc mã.');
      }
      receive(value);
    });
  }
  return (
    <Localized>
      <div className="activation-qr">
        <p>QR này do Admin cấp để mở phim. Chọn cách đọc mã; camera chỉ bật khi bạn bấm nút.</p>
        {!code && (
          <div className="qr-actions">
            <Button type="button" disabled={busy} onClick={running ? () => run(release) : start}>
              {busy ? 'Đang xử lý…' : running ? 'Tắt camera' : 'Bật camera đọc QR'}
            </Button>
            <label className="qr-file">
              Đọc ảnh QR
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                aria-label="Ảnh QR kích hoạt"
                disabled={busy}
                onChange={(e) => {
                  readFile(e.currentTarget.files?.[0]);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          </div>
        )}
        <div id={id} ref={container} className="qr-reader" />
        {running && !code && (
          <p role="status">Camera đang hoạt động. Đưa mã QR mở khóa phim vào khung.</p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {code && (
          <div className="qr-confirm">
            <p role="status">Đã đọc mã. Chưa kích hoạt và chưa trừ lượt sử dụng.</p>
            <Button type="button" onClick={() => onCode(code)}>
              Điền mã vào biểu mẫu
            </Button>
          </div>
        )}
        <p className="muted">
          Ảnh và hình camera được xử lý tại trình duyệt, không gửi lên máy chủ. Bạn cần xác nhận
          kích hoạt trong biểu mẫu.
        </p>
        <div className="qr-authenticator">
          <strong>Bạn muốn dùng Google Authenticator?</strong>
          <p>
            Đó là xác thực tài khoản bằng mã 6 số, không phải thanh toán hay cấp quyền xem phim.
          </p>
          <Button type="button" variant="outline" onClick={onAuthenticator}>
            Thiết lập Authenticator
          </Button>
        </div>
      </div>
    </Localized>
  );
}
