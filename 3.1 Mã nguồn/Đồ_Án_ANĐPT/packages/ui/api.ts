let csrf = '';
export const setCsrf = (value: string) => {
  csrf = value;
};
export async function api(path: string, body?: unknown, method?: string): Promise<any> {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const response = await fetch('/api/v1' + path, {
    method: method || (body === undefined ? 'GET' : 'POST'),
    credentials: 'include',
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...(csrf ? { 'X-CSRF-Token': csrf } : {}),
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    cache: 'no-store',
  });
  const data = await response
    .json()
    .catch(() => ({ message: 'Không nhận được phản hồi từ máy chủ.' }));
  if (!response.ok) throw new Error(data.message || 'Không thể thực hiện yêu cầu.');
  if (data.csrf) setCsrf(data.csrf);
  return data;
}
export function date(value: string | Date) {
  return new Date(value).toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}
export const labels: Record<string, string> = {
  LOCKED: 'Chưa mở khóa',
  PENDING: 'Chờ duyệt',
  ACTIVE: 'Đã mở khóa',
  REJECTED: 'Từ chối',
  EXPIRED: 'Hết hạn',
  REVOKED: 'Đã thu hồi',
  APPROVED: 'Đã duyệt',
  QUEUED: 'Đang chờ',
  CLAIMED: 'Đang nhận',
  TRANSCODING: 'Chuyển mã',
  ENCRYPTING: 'Mã hóa',
  PACKAGING: 'Đóng gói',
  READY: 'Sẵn sàng',
  COMPLETED: 'Hoàn thành',
  FAILED: 'Thất bại',
};
