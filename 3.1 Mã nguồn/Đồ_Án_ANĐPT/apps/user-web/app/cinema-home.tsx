'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  LockKeyhole,
  Play,
  Sparkles,
  Compass,
  Clapperboard,
  House,
  Film,
} from 'lucide-react';
import { Localized, useLanguage } from '../../../packages/ui/i18n';
import { MovieCard } from './movie-card';
import { HeroPreview } from './hero-preview';

function FilmRow({
  title,
  subtitle,
  href,
  movies,
  className = '',
}: {
  title: string;
  subtitle: string;
  href: string;
  movies: any[];
  className?: string;
}) {
  const rail = useRef<HTMLDivElement>(null);
  const lang = useLanguage();
  if (!movies.length) return null;
  return (
    <Localized>
      <section className={'film-section ' + className} aria-label={title}>
        <div className="film-section-heading">
          <div>
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <div className="film-row-actions">
            <Link href={href}>Xem tất cả</Link>
            <button
              className="rail-control"
              aria-label={lang === 'vi' ? 'Cuộn phim sang trái' : 'Scroll films left'}
              onClick={() =>
                rail.current?.scrollBy({
                  left: -rail.current.clientWidth * 0.8,
                  behavior: 'smooth',
                })
              }
            >
              <ChevronLeft size={18} />
            </button>
            <button
              className="rail-control"
              aria-label={lang === 'vi' ? 'Cuộn phim sang phải' : 'Scroll films right'}
              onClick={() =>
                rail.current?.scrollBy({ left: rail.current.clientWidth * 0.8, behavior: 'smooth' })
              }
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
        <div className="film-rail" ref={rail}>
          {movies.map((m) => (
            <MovieCard key={m.id} movie={m} />
          ))}
        </div>
      </section>
    </Localized>
  );
}

function GenreArtwork({ genre }: { genre: string }) {
  const Icon =
    (
      {
        'Phiêu lưu': Compass,
        'Tình cảm': Heart,
        'Tài liệu': Clapperboard,
        'Gia đình': House,
      } as Record<string, typeof Film>
    )[genre] || Film;
  return <Icon className="genre-art" aria-hidden="true" strokeWidth={1.25} />;
}

export function CinemaHome({
  movies,
  bannerMovies = [],
  history,
  onFavorite,
}: {
  movies: any[];
  bannerMovies?: any[];
  history: any[];
  onFavorite: (movie: any) => void;
}) {
  const [picked, setPicked] = useState<{ id: string; lead: string } | null>(null);
  const language = useLanguage();
  const featured = movies.filter((m) => m.featured);
  const selection = (
    bannerMovies.length ? bannerMovies : [...featured, ...movies.filter((m) => !m.featured)]
  ).slice(0, 6);
  const lead = selection[0]?.heroPreview?.url || selection[0]?.id || '';
  const index =
    picked && picked.lead === lead
      ? Math.max(
          0,
          selection.findIndex((m) => m.id === picked.id),
        )
      : 0;
  const setIndex = (next: number) =>
    setPicked({ id: selection[(next + selection.length) % selection.length]?.id, lead });
  const hero = selection[index];
  const latest = [...movies].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
  const genres = [...new Set(movies.flatMap((m) => m.genres))] as string[];
  const continuing = history.filter(
    (h) =>
      h.position > 0 &&
      (!h.duration || h.position < h.duration * 0.95) &&
      movies.some((m) => m.id === h.episode.movieId),
  );
  if (!hero)
    return (
      <Localized>
        <div className="empty">
          <Sparkles size={32} />
          <h1>Bộ sưu tập đang được chuẩn bị</h1>
          <p>Phim sẽ xuất hiện sau khi được kiểm tra và phát hành.</p>
        </div>
      </Localized>
    );
  return (
    <Localized>
      <div className="cinema-home">
        <section
          className="hero cinema-hero"
          aria-label="Phim được giới thiệu"
          style={{ backgroundImage: `url(${hero.heroPreview?.image || hero.backdrop})` }}
        >
          {hero.heroPreview && <HeroPreview key={hero.heroPreview.url} {...hero.heroPreview} />}
          <div className="hero-shade" />
          <div className="hero-content">
            <span className="cinema-eyebrow">
              <Sparkles size={16} /> COMNGON TUYỂN CHỌN
            </span>
            <h1>{hero.title}</h1>
            <div className="hero-meta">
              <span>{hero.year}</span>
              <i />
              <span>{hero.kind === 'SERIES' ? 'Phim bộ' : 'Phim lẻ'}</span>
              {hero.episodes?.length > 0 && (
                <>
                  <i />
                  <span>
                    {hero.episodes.length} {language === 'vi' ? 'tập' : 'episodes'}
                  </span>
                </>
              )}
              {hero.demo && <span className="cinema-demo">Nội dung demo</span>}
            </div>
            <p className="hero-description">{hero.description}</p>
            <div className="hero-buttons">
              <Link href={'/movies/' + hero.id} className="btn primary">
                {hero.access === 'ACTIVE' ? (
                  <Play size={19} fill="currentColor" />
                ) : (
                  <LockKeyhole size={19} />
                )}
                {hero.access === 'ACTIVE' ? 'Xem ngay' : 'Mở khóa phim'}
              </Link>
              <button
                className="btn translucent"
                onClick={() => onFavorite(hero)}
                aria-pressed={!!hero.favorite}
              >
                <Heart size={19} fill={hero.favorite ? 'currentColor' : 'none'} />
                {hero.favorite ? 'Đã lưu' : 'Lưu phim'}
              </button>
            </div>
          </div>
          {selection.length > 1 && (
            <div className="hero-selector" aria-label="Chọn phim giới thiệu">
              <div className="hero-selector-heading">
                <span>KHÁM PHÁ TIẾP</span>
                <div>
                  <button
                    aria-label="Phim trước"
                    onClick={() => setIndex((index + selection.length - 1) % selection.length)}
                  >
                    <ChevronLeft size={19} />
                  </button>
                  <button
                    aria-label="Phim tiếp theo"
                    onClick={() => setIndex((index + 1) % selection.length)}
                  >
                    <ChevronRight size={19} />
                  </button>
                </div>
              </div>
              <div className="hero-thumbnails">
                {selection.map((m, i) => (
                  <button
                    key={m.id}
                    aria-label={(language === 'vi' ? 'Giới thiệu: ' : 'Feature: ') + m.title}
                    aria-pressed={hero.id === m.id}
                    onClick={() => setIndex(i)}
                  >
                    <img src={m.backdrop} alt="" />
                    <span>{m.title}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
        <div className="cinema-collection">
          <section className="genre-discovery" aria-label="Khám phá theo thể loại">
            <div>
              <h2>Hôm nay, bạn muốn xem gì?</h2>
            </div>
            <div className="genre-tiles">
              {genres.slice(0, 6).map((g, i) => (
                <Link
                  className={'genre-tile genre-' + i}
                  href={'/explore?genre=' + encodeURIComponent(g)}
                  key={g}
                >
                  <span>{g}</span>
                  <small>Khám phá phim</small>
                  <GenreArtwork genre={g} />
                </Link>
              ))}
            </div>
          </section>
          {continuing.length > 0 && (
            <section className="film-section">
              <div className="film-section-heading">
                <div>
                  <h2>Tiếp tục xem</h2>
                  <p>Trở lại câu chuyện bạn đang theo dõi.</p>
                </div>
                <Link href="/history">Lịch sử xem</Link>
              </div>
              <div className="continue-rail">
                {continuing.slice(0, 6).map((h) => (
                  <Link
                    key={h.episodeId}
                    href={'/movies/' + h.episode.movieId}
                    className="continue-card"
                  >
                    <img src={h.episode.movie.backdrop || h.episode.movie.poster} alt="" />
                    <div>
                      <strong>{h.episode.movie.title}</strong>
                      <p>{h.episode.title}</p>
                      <progress
                        aria-label="Tiến độ xem"
                        value={h.position}
                        max={h.duration || h.position || 1}
                      />
                    </div>
                    <Play size={18} />
                  </Link>
                ))}
              </div>
            </section>
          )}
          <div
            className={'cinema-split' + (movies.some((m) => m.kind === 'MOVIE') ? '' : ' single')}
          >
            <FilmRow
              className="featured-panel"
              title="Phim nổi bật"
              subtitle="Những câu chuyện được ComNgon tuyển chọn."
              href="/explore"
              movies={selection}
            />
            <FilmRow
              className="movies-panel"
              title="Phim lẻ"
              subtitle="Một câu chuyện trọn vẹn."
              href="/explore?kind=MOVIE"
              movies={movies.filter((m) => m.kind === 'MOVIE')}
            />
          </div>
          <FilmRow
            title="Mới trên ComNgon"
            subtitle="Thêm một lựa chọn cho buổi tối của bạn."
            href="/explore?sort=new"
            movies={latest.slice(0, 12)}
          />
          <FilmRow
            title="Phim bộ"
            subtitle="Theo chân nhân vật qua từng tập phim."
            href="/explore?kind=SERIES"
            movies={movies.filter((m) => m.kind === 'SERIES')}
          />
        </div>
      </div>
    </Localized>
  );
}
