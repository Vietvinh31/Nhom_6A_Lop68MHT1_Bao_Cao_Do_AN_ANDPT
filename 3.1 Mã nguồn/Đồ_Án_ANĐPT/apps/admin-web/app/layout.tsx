import { LocaleProvider } from '../../../packages/ui/i18n';
import { ThemeProvider } from '../../../packages/ui/theme';
import { ThemeScript } from '../../../packages/ui/theme-script';
import type { Metadata } from 'next';
import '../../../packages/ui/styles.css';
import './admin.css';
import './drm.css';
import '../../../packages/ui/theme.css';
export const metadata: Metadata = {
  title: 'ComNgon — Một thế giới điện ảnh, dành riêng cho bạn',
  description: 'Nền tảng xem phim với bảo vệ nội dung ClearKey. Đồ án An toàn thông tin.',
  icons: { icon: '/favicon.svg' },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" data-theme="dark" suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body>
        <LocaleProvider>
          <ThemeProvider>{children}</ThemeProvider>
        </LocaleProvider>
      </body>
    </html>
  );
}
