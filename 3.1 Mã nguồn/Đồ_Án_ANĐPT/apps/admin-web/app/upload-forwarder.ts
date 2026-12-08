// Node Route Handler: stream large multipart bodies without Next Proxy's 10 MB clone.
export async function forwardAdminUpload(request: Request, apiPath: string, maxFileMB: number) {
  const error = (status: number, message: string) =>
    Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } });
  const type = request.headers.get('content-type') || '';
  if (!type.startsWith('multipart/form-data;') || !type.includes('boundary='))
    return error(400, 'Yêu cầu upload phải là multipart/form-data.');
  const maxBody = (maxFileMB + 1) * 1024 * 1024; // Allow multipart headers above the file limit enforced by Nest/Multer.
  const length = request.headers.get('content-length');
  if (length && (!/^\d+$/.test(length) || Number(length) > maxBody))
    return error(413, `Tối đa ${maxFileMB} MB cho video.`);
  if (!request.body) return error(400, 'Chưa chọn video.');
  const origin = request.headers.get('origin');
  const csrf = request.headers.get('x-csrf-token');
  if (!origin || !csrf) return error(403, 'Thiếu Origin hoặc CSRF token.');
  const base = process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000';
  const headers = new Headers({ 'x-comngon-portal': 'admin', Origin: origin });
  headers.set('Cookie', request.headers.get('cookie') || '');
  let exceeded = false;
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(15 * 60 * 1000)]);
  try {
    // Authorize before accepting the large body. Nest rechecks authorization on POST.
    const auth = await fetch(base + '/api/v1/auth/me', {
      headers,
      cache: 'no-store',
      signal,
      redirect: 'error',
    });
    if (!auth.ok)
      return error(
        auth.status === 401 ? 401 : 503,
        'Không xác thực được phiên đăng nhập. Hãy đăng nhập lại hoặc kiểm tra API.',
      );
    const me = await auth.json();
    if (me.user?.role !== 'ADMIN' || me.mfaRequired || me.csrf !== csrf)
      return error(403, 'Cần quyền Admin, phiên đăng nhập và CSRF token hợp lệ để upload.');
    headers.set('Content-Type', type);
    headers.set('X-CSRF-Token', csrf);
    if (length) headers.set('Content-Length', length);
    let bytes = 0;
    const body = request.body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, controller) {
          bytes += chunk.byteLength;
          if (bytes > maxBody) {
            exceeded = true;
            throw new Error('UPLOAD_BODY_LIMIT');
          }
          controller.enqueue(chunk);
        },
      }),
    );
    const init: RequestInit & { duplex: 'half' } = {
      method: 'POST',
      headers,
      body,
      duplex: 'half',
      cache: 'no-store',
      redirect: 'error',
      signal,
    };
    const response = await fetch(base + apiPath, init);
    if (!response.headers.get('content-type')?.includes('application/json'))
      return error(
        response.ok ? 502 : response.status,
        'API chưa xử lý được upload. Hãy thử lại và kiểm tra dịch vụ API.',
      );
    return new Response(response.body, {
      status: response.status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  } catch {
    if (exceeded) return error(413, `Tối đa ${maxFileMB} MB cho video.`);
    if (signal.aborted)
      return error(
        504,
        'Upload bị ngắt hoặc quá thời gian chờ. Kiểm tra trạng thái tập trước khi thử lại.',
      );
    return error(502, 'Không kết nối được API upload. Kiểm tra dịch vụ API rồi thử lại.');
  }
}
