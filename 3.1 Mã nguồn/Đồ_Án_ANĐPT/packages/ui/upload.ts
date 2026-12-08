export function uploadError(status: number, body: string) {
  try {
    const parsed = JSON.parse(body);
    const message = Array.isArray(parsed?.message) ? parsed.message.join('; ') : parsed?.message;
    if (typeof message === 'string' && message.trim()) return message.slice(0, 500);
  } catch {
    /* Reverse proxies may return plain text or HTML, not JSON. */
  }
  if (status === 413) return 'Video vượt giới hạn dung lượng cho phép.';
  if (status === 401) return 'Phiên đăng nhập hết hạn. Hãy đăng nhập lại rồi thử upload.';
  if (status === 403) return 'Upload bị từ chối. Kiểm tra quyền Admin và phiên đăng nhập.';
  return `Upload chưa thành công (HTTP ${status || 'không kết nối'}). Hãy kiểm tra API và thử lại.`;
}

export function uploadVideo(
  url: string,
  file: File,
  csrf: string,
  progress: (value: number) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    xhr.timeout = 15 * 60 * 1000;
    xhr.setRequestHeader('X-CSRF-Token', csrf);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) progress(Math.round((ev.loaded / ev.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(uploadError(xhr.status, xhr.responseText)));
        return;
      }
      try {
        const data = JSON.parse(xhr.responseText);
        if (!data?.id) throw new Error();
        resolve();
      } catch {
        reject(
          new Error(
            'Máy chủ trả phản hồi không hợp lệ. Tải lại danh sách tập để kiểm tra trước khi upload lại.',
          ),
        );
      }
    };
    xhr.onerror = () => reject(new Error('Mất kết nối khi upload. Kiểm tra API và thử lại.'));
    xhr.ontimeout = () =>
      reject(
        new Error('Upload quá thời gian chờ 15 phút. Kiểm tra kết nối và trạng thái tập phim.'),
      );
    xhr.onabort = () => reject(new Error('Upload đã bị hủy.'));
    const body = new FormData();
    body.append('video', file);
    xhr.send(body);
  });
}
