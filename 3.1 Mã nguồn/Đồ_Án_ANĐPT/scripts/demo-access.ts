import 'dotenv/config';
import { mkdir, writeFile } from 'node:fs/promises';
async function main() {
  await mkdir('.runtime', { recursive: true });
  const simple = process.env.DEMO_SIMPLE_LOGIN === 'true';
  await writeFile(
    '.runtime/DEMO_ACCESS.md',
    `# ComNgon — thông tin demo cục bộ\n\nUser: http://localhost:3000\nAdmin: http://localhost:3001\n\n## User\nTài khoản: ${simple ? 'user1' : process.env.SEED_USER_EMAIL}\nMật khẩu: ${process.env.SEED_USER_PASSWORD}\n\n## Admin\nTài khoản: ${simple ? 'admin' : process.env.SEED_ADMIN_EMAIL}\nMật khẩu: ${process.env.SEED_ADMIN_PASSWORD}\n\nAdmin đăng nhập bằng tài khoản và mật khẩu, không bắt buộc Google Authenticator. User đã bật xác thực hai bước vẫn cần nhập mã trong ứng dụng. QR kích hoạt phim và QR Authenticator có mục đích khác nhau.\n\nHai cổng có cookie riêng, có thể mở cùng trình duyệt. Tài khoản ngắn và mật khẩu 123456 chỉ dành cho demo cục bộ.\n`,
    { mode: 0o600 },
  );
  console.log(
    'Demo access saved to ignored .runtime/DEMO_ACCESS.md; Admin uses password login; enrolled User MFA remains required.',
  );
}
void main();
