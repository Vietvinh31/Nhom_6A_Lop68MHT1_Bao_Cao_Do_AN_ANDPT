'use client';
import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { useLanguage } from '../../../packages/ui/i18n';

export function HeroPreview({
  url,
  image,
  duration,
}: {
  url: string;
  image: string;
  duration: number;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(false);
  const [tabVisible, setTabVisible] = useState(true);
  const [reduce, setReduce] = useState(true);
  const [paused, setPaused] = useState(false);
  const [explicitPlay, setExplicitPlay] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const en = useLanguage() === 'en';
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    const update = () => setReduce(preference.matches || !!connection?.saveData);
    update();
    setReady(true);
    const visibility = () => setTabVisible(!document.hidden);
    visibility();
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: 0.1,
    });
    if (video.current) observer.observe(video.current);
    preference.addEventListener('change', update);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      observer.disconnect();
      preference.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  const allowed = ready && visible && tabVisible && !paused && !failed && (!reduce || explicitPlay);
  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (!allowed) {
      element.pause();
      return;
    }
    let cancelled = false;
    if (!element.getAttribute('src')) element.src = url;
    element.muted = true;
    void element.play().catch(() => {
      if (!cancelled) setBlocked(true);
    });
    return () => {
      cancelled = true;
      element.pause();
    };
  }, [allowed, url]);
  return (
    <>
      <video
        ref={video}
        className={`hero-preview${loaded && !failed ? ' is-loaded' : ''}`}
        muted
        loop
        playsInline
        preload="none"
        poster={image}
        aria-hidden="true"
        onPlaying={() => {
          setLoaded(true);
          setPlaying(true);
          setBlocked(false);
        }}
        onPause={() => setPlaying(false)}
        onError={() => setFailed(true)}
      />
      {!failed && (
        <button
          type="button"
          className="hero-preview-control"
          aria-label={
            playing
              ? en
                ? 'Pause preview'
                : 'Tạm dừng xem trước'
              : en
                ? 'Play preview'
                : 'Phát xem trước'
          }
          onClick={() => {
            if (playing) {
              setPaused(true);
              video.current?.pause();
            } else {
              setPaused(false);
              setExplicitPlay(true);
              setBlocked(false);
              // A direct gesture also recovers browsers that denied automatic playback.
              if (video.current) {
                video.current.src ||= url;
                video.current.muted = true;
                void video.current.play().catch(() => setBlocked(true));
              }
            }
          }}
        >
          {playing ? <Pause size={15} /> : <Play size={15} />}
          <span>
            {en ? 'Preview' : 'Xem trước'} · {Math.round(duration * 10) / 10}s ·{' '}
            {en ? 'Muted' : 'Không tiếng'}
          </span>
          {blocked && <span className="sr-only">{en ? 'Press to play' : 'Nhấn để phát'}</span>}
        </button>
      )}
    </>
  );
}
