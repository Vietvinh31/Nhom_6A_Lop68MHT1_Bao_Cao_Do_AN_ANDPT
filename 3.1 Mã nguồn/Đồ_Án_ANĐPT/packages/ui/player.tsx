'use client';
import { Localized } from './i18n';
import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, LoaderCircle } from 'lucide-react';
import { api } from './api';
declare global {
  interface Window {
    shaka: any;
  }
}
export function Player({
  episodeId,
  preview = false,
  onReady,
  lab,
  onEvidence,
}: {
  episodeId: string;
  preview?: boolean;
  onReady?: () => void;
  lab?: { token: string; csrf: string };
  onEvidence?: (message: string) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [watermark, setWatermark] = useState('');
  const [position, setPosition] = useState(0);
  const [opacity, setOpacity] = useState(0.5);
  const [loading, setLoading] = useState(true);
  const [demo, setDemo] = useState(false);
  const [drmEnabled, setDrmEnabled] = useState(true);
  const evidenceRef = useRef(onEvidence);
  evidenceRef.current = onEvidence;
  useEffect(() => {
    setError('');
    setLoading(true);
    setWatermark('');
    setPosition(0);
    setDemo(false);
    let player: any;
    let session: any;
    let timer: ReturnType<typeof setInterval>;
    let cancelled = false;
    let created: string | undefined;
    const evidence = (message: string) => {
      if (!cancelled) evidenceRef.current?.(message);
    };
    const call = async (path: string, body?: unknown) => {
      if (!lab) return api(path, body);
      const response = await fetch('/api/v1' + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-DRM-Lab': lab.token,
          'X-CSRF-Token': lab.csrf,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
      evidence(`${path.startsWith('/playback') ? 'Phiên phát' : 'API'} · HTTP ${response.status}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || 'Yêu cầu bị từ chối.');
      return data;
    };
    async function init() {
      try {
        const mod = await import('shaka-player/dist/shaka-player.compiled.js');
        const shaka = (mod as any).default || mod;
        shaka.polyfill.installAll();
        if (!shaka.Player.isBrowserSupported())
          throw new Error(
            'Trình duyệt chưa hỗ trợ EME. Vui lòng dùng Chrome hoặc Edge qua localhost/HTTPS.',
          );
        evidence('Shaka Player · ' + shaka.Player.version);
        session = await call('/playback', { episodeId, preview });
        created = session.id;
        if (cancelled) {
          await call(`/playback/${session.id}/close`, {});
          return;
        }
        setWatermark(session.watermark);
        setDemo(session.demo === true);
        setDrmEnabled(session.drmEnabled !== false);
        setOpacity(session.watermarkOpacity || 0.5);
        player = new shaka.Player();
        await player.attach(ref.current);
        player.configure({
          ...(session.drmEnabled !== false
            ? { drm: { servers: { 'org.w3.clearkey': location.origin + session.license } } }
            : {}),
          streaming: { bufferingGoal: 15, rebufferingGoal: 2 },
        });
        player.getNetworkingEngine().registerRequestFilter((type: number, request: any) => {
          if (lab) request.headers['X-DRM-Lab'] = lab.token;
          request.allowCrossSiteCredentials = true;
          if (type === shaka.net.NetworkingEngine.RequestType.LICENSE) {
            evidence('Đang yêu cầu license ClearKey');
            request.headers['X-Playback-Session'] = session.id;
            request.headers['Content-Type'] = 'application/json';
          } else request.headers['X-Media-Token'] = session.mediaToken;
        });
        const me = lab || (await api('/auth/me'));
        player.getNetworkingEngine().registerRequestFilter((type: number, request: any) => {
          if (type === shaka.net.NetworkingEngine.RequestType.LICENSE)
            request.headers['X-CSRF-Token'] = me.csrf;
        });
        player.getNetworkingEngine().registerResponseFilter((type: number, response: any) => {
          if (type === shaka.net.NetworkingEngine.RequestType.LICENSE)
            evidence('License · HTTP ' + response.status);
          if (type === shaka.net.NetworkingEngine.RequestType.MANIFEST)
            evidence('Manifest DASH · HTTP ' + response.status);
        });
        player.addEventListener('error', (event: any) => {
          evidence('Shaka lỗi · ' + (event.detail?.code || 'UNKNOWN'));
          if (typeof event.detail?.data?.[1] === 'number')
            evidence('Yêu cầu thất bại · HTTP ' + event.detail.data[1]);
          setError('Không thể phát video. Kiểm tra quyền xem hoặc thử tải lại.');
        });
        await player.load(location.origin + session.manifest);
        if (cancelled) return;
        evidence('Hệ thống khóa thực tế · ' + (player.keySystem() || 'Không DRM'));
        evidence('Đã nạp nội dung · nhấn Play để phát');
        const ready = await call(`/playback/${session.id}/heartbeat`, {
          position: ref.current?.currentTime || 0,
          duration: Number.isFinite(ref.current?.duration) ? ref.current!.duration : 0,
        });
        session.mediaToken = ready.mediaToken;
        setLoading(false);
        onReady?.();
        timer = setInterval(async () => {
          setPosition((p) => (p + 1) % 4);
          try {
            const fresh = await call(`/playback/${session.id}/heartbeat`, {
              position: ref.current?.currentTime || 0,
              duration: Number.isFinite(ref.current?.duration) ? ref.current!.duration : 0,
            });
            session.mediaToken = fresh.mediaToken;
          } catch (e: any) {
            if (cancelled) return;
            setError(e.message);
            ref.current?.pause();
            clearInterval(timer);
            await player.unload().catch(() => {});
          }
        }, 15000);
      } catch (e: any) {
        if (!cancelled) {
          evidence('Không mở được phiên phát / nội dung');
          setError(e.message || 'Không thể mở video.');
          setLoading(false);
        }
      }
    }
    void init();
    return () => {
      cancelled = true;
      clearInterval(timer);
      void player?.destroy().catch(() => {});
      if (created) void call(`/playback/${created}/close`, {}).catch(() => {});
    };
    // Session lifecycle follows episode changes only.
  }, [episodeId, preview, lab]);
  return (
    <Localized>
      {
        <div>
          <div className="video-wrap">
            <video
              ref={ref}
              onPlaying={() => evidenceRef.current?.('Video đang phát · sự kiện playing')}
              controls
              playsInline
              controlsList="nodownload"
              aria-label="Trình phát ComNgon"
            />
            {watermark && (
              <span
                className={`watermark pos-${position}`}
                style={{ opacity: Math.max(0.2, opacity - (position % 2) * 0.12) }}
              >
                ComNgon · {watermark}
              </span>
            )}
            {loading && !error && (
              <div className="player-loading">
                <LoaderCircle className="spin" /> Đang xác thực quyền xem…
              </div>
            )}
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <p className="player-caption">
            <ShieldCheck size={16} />{' '}
            {drmEnabled
              ? 'MPEG-DASH · ClearKey · Nội dung mã hóa'
              : 'MPEG-DASH · Không DRM · Video không mã hóa'}{' '}
            {demo && <span>Video demo minh họa</span>}
          </p>
        </div>
      }
    </Localized>
  );
}
