'use client';
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Upload, X } from 'lucide-react';
export type ArtworkValue = { url: string; file?: File };
export function ArtworkPicker({
  label,
  shape,
  value,
  onChange,
  disabled,
}: {
  label: string;
  shape: 'poster' | 'backdrop';
  value: ArtworkValue;
  onChange: (v: ArtworkValue) => void;
  disabled: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(value.url);
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!value.file) {
      setPreview(value.url);
      return;
    }
    const url = URL.createObjectURL(value.file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value.file, value.url]);
  function choose(files: FileList | null) {
    if (disabled || !files?.length) return;
    if (files.length !== 1) {
      setError('Mỗi ô chỉ nhận một ảnh.');
      return;
    }
    const file = files[0];
    if (
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setError('Chọn JPG, PNG hoặc WebP, tối đa 5 MB.');
      return;
    }
    setError('');
    onChange({ url: '', file });
  }
  return (
    <section className="artwork-picker" aria-label={label}>
      <h4>{label}</h4>
      <div
        className={
          'artwork-drop ' +
          (shape === 'poster' ? 'artwork-portrait' : 'artwork-landscape') +
          (dragging ? ' dragging' : '')
        }
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files);
        }}
      >
        {preview ? (
          <img src={preview} alt={'Xem trước ' + label} />
        ) : (
          <ImagePlus size={32} aria-hidden="true" />
        )}
        <p>{preview ? 'Kéo ảnh mới vào đây để thay' : 'Kéo và thả ảnh vào đây'}</p>
        <button
          type="button"
          className="btn outline small"
          disabled={disabled}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} />
          {preview ? 'Thay ảnh' : 'Chọn ảnh từ máy'}
        </button>
        <input
          ref={input}
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={'Chọn ' + label}
          disabled={disabled}
          onChange={(e) => {
            choose(e.target.files);
            e.target.value = '';
          }}
        />
      </div>
      {value.file && (
        <small className="artwork-filename">
          {value.file.name} · {(value.file.size / 1024 / 1024).toFixed(2)} MB
        </small>
      )}
      <small>
        {shape === 'poster'
          ? 'Ảnh bìa dọc trên thẻ phim · tỷ lệ gợi ý 2:3.'
          : 'Ảnh nền ngang của phim · tỷ lệ gợi ý 16:9.'}
      </small>
      {preview && (
        <button
          className="artwork-remove"
          type="button"
          disabled={disabled}
          onClick={() => {
            onChange({ url: '' });
            setError('');
          }}
        >
          <X size={14} /> Bỏ ảnh, dùng ảnh tự động
        </button>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
