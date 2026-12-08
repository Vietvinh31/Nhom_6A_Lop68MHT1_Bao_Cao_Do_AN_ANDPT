'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { Bell, CheckCheck, LoaderCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { api } from '../../../packages/ui/api';
import { useLanguage } from '../../../packages/ui/i18n';

type Notice = {
  id: string;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
};
export function NotificationMenu({
  signedIn,
  items,
  onUpdate,
  onOpen,
}: {
  signedIn: boolean;
  items: Notice[];
  onUpdate: (items: Notice[]) => void;
  onOpen: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [limit, setLimit] = useState(6);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const id = useId();
  const path = usePathname();
  const en = useLanguage() === 'en';
  const t = (vi: string, english: string) => (en ? english : vi);
  const unread = signedIn ? items.filter((item) => !item.readAt).length : 0;
  useEffect(() => {
    setOpen(false);
  }, [path]);
  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);
  useEffect(() => {
    if (!open || !signedIn) return;
    let cancelled = false;
    setBusy(true);
    setError('');
    api('/notifications')
      .then((data) => {
        if (!cancelled) onUpdate(data);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, signedIn, onUpdate]);
  async function markAllRead() {
    setBusy(true);
    setError('');
    try {
      await api('/notifications/read', {});
      onUpdate(await api('/notifications'));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const visible = (unreadOnly ? items.filter((item) => !item.readAt) : items).slice(0, limit);
  const count = unreadOnly ? unread : items.length;
  return (
    <div className="notification-menu" ref={root}>
      <button
        ref={trigger}
        type="button"
        className="notification-button"
        aria-label={t('Thông báo', 'Notifications')}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          if (!open) {
            onOpen();
            setLimit(6);
          }
          setOpen(!open);
        }}
      >
        <Bell size={22} />
        {unread > 0 && <i />}
      </button>
      {open && (
        <section
          id={id}
          className="notification-popover"
          role="dialog"
          aria-label={t('Thông báo', 'Notifications')}
        >
          <div className="notification-popover-heading">
            <h2>{t('Thông báo', 'Notifications')}</h2>
            <button
              ref={closeButton}
              type="button"
              className="icon-button"
              aria-label={t('Đóng thông báo', 'Close notifications')}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
              }}
            >
              <X size={20} />
            </button>
          </div>
          {!signedIn ? (
            <div className="notification-empty">
              <Bell size={32} />
              <p>
                {t('Đăng nhập để xem thông báo của bạn.', 'Sign in to view your notifications.')}
              </p>
              <Link href="/login" className="btn primary small">
                {t('Đăng nhập', 'Sign in')}
              </Link>
            </div>
          ) : (
            <>
              <div
                className="notification-filters"
                aria-label={t('Lọc thông báo', 'Notification filters')}
              >
                <button
                  type="button"
                  aria-pressed={!unreadOnly}
                  onClick={() => {
                    setUnreadOnly(false);
                    setLimit(6);
                  }}
                >
                  {t('Tất cả', 'All')}
                </button>
                <button
                  type="button"
                  aria-pressed={unreadOnly}
                  onClick={() => {
                    setUnreadOnly(true);
                    setLimit(6);
                  }}
                >
                  {t('Chưa đọc', 'Unread')}
                  {unread > 0 && <span>{unread}</span>}
                </button>
              </div>
              <button
                type="button"
                className="notification-mark-read"
                disabled={busy || !unread}
                onClick={markAllRead}
              >
                <CheckCheck size={17} />
                {t('Đánh dấu tất cả đã đọc', 'Mark all as read')}
              </button>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="notification-popover-list" aria-busy={busy}>
                {busy ? (
                  <div className="notification-empty" role="status">
                    <LoaderCircle className="spin" size={24} />
                    <p>{t('Đang tải thông báo…', 'Loading notifications…')}</p>
                  </div>
                ) : visible.length ? (
                  visible.map((item) => (
                    <article
                      key={item.id}
                      className={`notification-item${!item.readAt ? ' unread' : ''}`}
                    >
                      <span className="notification-item-icon">
                        <Bell size={20} />
                      </span>
                      <div>
                        <h3>{item.title}</h3>
                        <p>{item.message}</p>
                        <time dateTime={item.createdAt}>
                          {new Date(item.createdAt).toLocaleString(en ? 'en-GB' : 'vi-VN', {
                            hour: '2-digit',
                            minute: '2-digit',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </time>
                      </div>
                      {!item.readAt && (
                        <span
                          className="notification-unread-dot"
                          aria-label={t('Chưa đọc', 'Unread')}
                        />
                      )}
                    </article>
                  ))
                ) : (
                  !error && (
                    <div className="notification-empty">
                      <Bell size={30} />
                      <p>
                        {unreadOnly
                          ? t('Bạn đã đọc hết thông báo.', 'You are all caught up.')
                          : t('Chưa có thông báo.', 'No notifications yet.')}
                      </p>
                    </div>
                  )
                )}
              </div>
              {!busy && count > limit && (
                <button
                  type="button"
                  className="notification-more"
                  onClick={() => setLimit(limit + 6)}
                >
                  {t('Xem thêm thông báo', 'Show more notifications')}
                </button>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
