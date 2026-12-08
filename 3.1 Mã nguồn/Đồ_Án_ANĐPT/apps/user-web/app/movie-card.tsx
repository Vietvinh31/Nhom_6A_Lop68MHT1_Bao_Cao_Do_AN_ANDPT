'use client';
import Link from 'next/link';
import { Crown, LockKeyhole, Play, Unlock } from 'lucide-react';
import { Localized } from '../../../packages/ui/i18n';

export function MovieCard({ movie, landscape = false }: { movie: any; landscape?: boolean }) {
  return (
    <Localized>
      <Link href={'/movies/' + movie.id} className={'movie-card ' + (landscape ? 'landscape' : '')}>
        <div
          className="poster"
          style={{ backgroundImage: `url(${landscape ? movie.backdrop : movie.poster})` }}
        >
          <div className="poster-shade" />
          <span className="poster-top">
            {movie.access === 'ACTIVE' ? (
              <span className="badge active">
                <Unlock size={12} /> Đã mở khóa
              </span>
            ) : movie.featured ? (
              <span className="badge exclusive">
                <Crown size={12} /> Tuyển chọn
              </span>
            ) : (
              <span className="quality">
                <LockKeyhole size={12} /> Mở khóa
              </span>
            )}
          </span>
          {(movie.demo || landscape) && <span className="poster-title">{movie.title}</span>}
          <span className="poster-hover">
            <Play fill="currentColor" size={24} />
          </span>
          {movie.demo && <span className="demo-tag">DEMO</span>}
        </div>
        {!landscape && (
          <div className="card-meta">
            <strong>{movie.title}</strong>
            <span>
              {movie.year}
              <i />
              {movie.kind === 'SERIES' ? 'Phim bộ' : 'Phim lẻ'}
              <i />
              {movie.genres[0]}
            </span>
          </div>
        )}
      </Link>
    </Localized>
  );
}
