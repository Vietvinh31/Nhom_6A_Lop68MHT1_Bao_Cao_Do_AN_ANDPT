'use client';
import { useState } from 'react';
import { api } from '../../../packages/ui/api';
import { Button } from '../../../packages/ui/button';
import { CheckCircle2, Circle, Download, FlaskConical, XCircle } from 'lucide-react';
import type { DrmAsset } from './drm-center';
type ProofResult = {
  frame?: string;
  episodeId: string;
  movieTitle: string;
  episodeTitle: string;
  executedAt: string;
  passed: boolean;
  noKeyRejected: boolean;
  wrongKeyRejected: boolean;
  correctKeyDecoded: boolean;
  cipher: string;
  scope: string;
};
export function DrmProofPanel({
  keys,
  selectedEpisodeId,
}: {
  keys: DrmAsset[];
  selectedEpisodeId?: string;
}) {
  const options = keys.filter(
    (k) =>
      k.asset.status === 'READY' &&
      !k.asset.episode.movie.deletedAt &&
      k.asset.duration !== null &&
      k.asset.duration > 0,
  );
  const [selectedId, setEpisodeId] = useState('');
  const episodeId =
    selectedEpisodeId ||
    (options.some((key) => key.asset.episode.id === selectedId)
      ? selectedId
      : options[0]?.asset.episode.id || '');
  const eligible = options.some((key) => key.asset.episode.id === episodeId);
  const [proof, setResult] = useState<ProofResult | null>(null);
  const result = proof?.episodeId === episodeId ? proof : null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <section id="drm-proof" className="panel drm-proof" aria-busy={busy}>
      <div className="drm-section-heading">
        <span className="drm-step">02</span>
        <div>
          <h2>Kiểm chứng mã hóa DRM</h2>
          <p>Video mã hóa chỉ giải mã được khi có đúng khóa.</p>
        </div>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError('');
          setResult(null);
          try {
            setResult(await api('/admin/drm/proof', { episodeId }));
          } catch (e: any) {
            setError(e.message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!selectedEpisodeId && (
          <label>
            Video kiểm chứng
            <select
              aria-label="Video kiểm chứng"
              value={episodeId}
              onChange={(e) => {
                setEpisodeId(e.target.value);
                setResult(null);
                setError('');
              }}
              disabled={busy}
            >
              {!options.length && <option value="">Chưa có video đủ điều kiện</option>}
              {options.map((k) => (
                <option key={k.id} value={k.asset.episode.id}>
                  {k.asset.episode.movie.title} — {k.asset.episode.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button disabled={busy || !episodeId || !eligible}>
          <FlaskConical size={17} />
          {busy ? 'Đang kiểm chứng…' : 'Chạy kiểm chứng'}
        </Button>
      </form>
      {!eligible && (
        <p className="drm-empty">
          Cần một video DRM có thời lượng lớn hơn 0 và đã xử lý xong tại mục Xử lý video.
        </p>
      )}
      <div className="drm-proof-cases" aria-label="Ba phép thử giải mã">
        {[
          {
            title: 'Không có khóa',
            expected: 'Mong đợi: không giải mã được',
            value: result?.noKeyRejected,
            success: 'Không giải mã được',
            failure: 'Giải mã được — cần kiểm tra',
          },
          {
            title: 'Khóa sai',
            expected: 'Mong đợi: không giải mã được',
            value: result?.wrongKeyRejected,
            success: 'Không giải mã được',
            failure: 'Giải mã được — cần kiểm tra',
          },
          {
            title: 'Khóa đúng',
            expected: 'Mong đợi: giải mã được 1 khung hình',
            value: result?.correctKeyDecoded,
            success: 'Giải mã thành công',
            failure: 'Không giải mã được',
          },
        ].map((item) => (
          <div
            className={
              'drm-proof-case ' + (item.value === undefined ? '' : item.value ? 'passed' : 'failed')
            }
            key={item.title}
          >
            <h3>{item.title}</h3>
            <p>{item.expected}</p>
            <strong>
              {item.value === undefined ? (
                <Circle size={18} />
              ) : item.value ? (
                <CheckCircle2 size={18} />
              ) : (
                <XCircle size={18} />
              )}
              {item.value === undefined
                ? busy
                  ? 'Đang chạy…'
                  : 'Chưa kiểm chứng'
                : item.value
                  ? item.success
                  : item.failure}
            </strong>
          </div>
        ))}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div role="status" className={'drm-proof-result ' + (result.passed ? 'passed' : 'failed')}>
          <h3>{result.passed ? 'Đạt 3/3 phép thử' : 'Chưa đạt — cần kiểm tra lại tài sản'}</h3>
          <p>
            <strong>
              {result.movieTitle} · {result.episodeTitle}
            </strong>
          </p>
          <p>
            {result.cipher} · {new Date(result.executedAt).toLocaleString('vi-VN')}
          </p>
          <small>{result.scope}. Kết quả được lưu trong nhật ký quản trị.</small>
          {result.frame && (
            <figure>
              <img
                src={result.frame}
                alt="Khung hình thực tế giải mã bằng khóa đúng"
                style={{ maxWidth: '100%', width: 480, borderRadius: 8 }}
              />
              <figcaption>
                Khung hình trích từ phân đoạn mã hóa bằng khóa đúng; không phải ảnh poster.
              </figcaption>
            </figure>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              // Export only the public proof fields, never an API object containing key material.
              const {
                episodeId,
                movieTitle,
                episodeTitle,
                executedAt,
                cipher,
                scope,
                noKeyRejected,
                wrongKeyRejected,
                correctKeyDecoded,
                passed,
              } = result;
              const blob = new Blob(
                [
                  JSON.stringify(
                    {
                      episodeId,
                      movieTitle,
                      episodeTitle,
                      executedAt,
                      cipher,
                      scope,
                      noKeyRejected,
                      wrongKeyRejected,
                      correctKeyDecoded,
                      passed,
                    },
                    null,
                    2,
                  ),
                ],
                { type: 'application/json' },
              );
              const url = URL.createObjectURL(blob);
              const anchor = document.createElement('a');
              anchor.href = url;
              anchor.download = 'comngon-drm-proof.json';
              anchor.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            <Download size={15} />
            Tải kết quả kiểm chứng
          </Button>
        </div>
      )}
      <p className="muted">
        Kiểm tra thực tế một khung hình của phân đoạn 480p đầu tiên, không đại diện toàn bộ video.
      </p>
    </section>
  );
}
