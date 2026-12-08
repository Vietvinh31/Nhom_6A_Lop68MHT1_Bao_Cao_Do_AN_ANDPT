export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <svg viewBox="0 0 64 64" width="46" height="46" fill="none" aria-hidden="true">
        <path d="M43 21 59 4M48 23 62 12" stroke="#ff943f" strokeWidth="3" strokeLinecap="round" />
        <path d="M10 31C10 18 48 17 53 31" fill="#fff0d8" />
        <path d="M5 31h53c-2 18-10 26-26 26S8 49 5 31Z" fill="#fff0d8" />
        <path d="M6 33c8 5 43 6 51-1" stroke="#e5b77d" strokeWidth="2" />
        <path d="m28 39 11 6-11 6Z" fill="#f57f2b" />
        <g fill="#1b2027">
          <ellipse cx="19" cy="25" rx="3" ry="2" />
          <ellipse cx="31" cy="23" rx="3" ry="2" />
          <ellipse cx="39" cy="28" rx="3" ry="2" />
          <ellipse cx="27" cy="29" rx="3" ry="2" />
        </g>
        <path
          d="M15 16c-4-4 4-5 0-10M25 14c-3-4 4-5 1-9"
          stroke="#ff943f"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      {!compact && (
        <span>
          Com<b>Ngon</b>
        </span>
      )}
    </span>
  );
}
