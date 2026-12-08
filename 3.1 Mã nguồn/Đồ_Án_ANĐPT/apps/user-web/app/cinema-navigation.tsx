'use client';
import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLayoutEffect, useRef, useState } from 'react';
import { useLanguage } from '../../../packages/ui/i18n';

const links = [
  ['/', 'Trang chủ', 'Home'],
  ['/explore', 'Khám phá', 'Explore'],
  ['/explore?kind=SERIES', 'Phim bộ', 'Series'],
  ['/explore?kind=MOVIE', 'Phim lẻ', 'Film'],
  ['/favorites', 'Phim của tôi', 'My list'],
] as const;

export function CinemaNavigation() {
  const path = usePathname();
  const kind = useSearchParams().get('kind');
  const language = useLanguage();
  const root = useRef<HTMLElement>(null);
  const indicator = useRef<HTMLSpanElement>(null);
  const [hovered, setHovered] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const active =
    path === '/'
      ? 0
      : path === '/explore'
        ? kind === 'SERIES'
          ? 2
          : kind === 'MOVIE'
            ? 3
            : 1
        : path === '/favorites'
          ? 4
          : -1;
  const target = hovered ?? focused ?? active;

  // Browser Back/Forward must not keep the preview of a previously focused link.
  useLayoutEffect(() => {
    setHovered(null);
    setFocused(null);
  }, [path, kind]);

  useLayoutEffect(() => {
    const nav = root.current;
    const line = indicator.current;
    if (!nav || !line) return;
    const anchors = nav.querySelectorAll('a');
    const align = () => {
      const link = anchors[target];
      line.style.opacity = link?.offsetWidth ? '1' : '0';
      if (!link) return;
      line.style.width = `${link.offsetWidth}px`;
      line.style.transform = `translateX(${link.offsetLeft}px)`;
    };
    align();
    const observer = new ResizeObserver(align);
    observer.observe(nav);
    anchors.forEach((link) => observer.observe(link));
    return () => observer.disconnect();
  }, [target, language]);

  return (
    <nav
      ref={root}
      className="cinema-nav"
      aria-label={language === 'en' ? 'Main navigation' : 'Điều hướng chính'}
      onPointerLeave={() => setHovered(null)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(null);
      }}
    >
      {links.map(([href, vi, en], index) => (
        <Link
          key={href}
          href={href}
          className={active === index ? 'active' : ''}
          aria-current={active === index ? 'page' : undefined}
          onPointerEnter={(event) => {
            if (event.pointerType !== 'touch') setHovered(index);
          }}
          onFocus={(event) => {
            setFocused(event.currentTarget.matches(':focus-visible') ? index : null);
          }}
        >
          {language === 'en' ? en : vi}
        </Link>
      ))}
      <span ref={indicator} className="cinema-nav-indicator" aria-hidden="true" />
    </nav>
  );
}
