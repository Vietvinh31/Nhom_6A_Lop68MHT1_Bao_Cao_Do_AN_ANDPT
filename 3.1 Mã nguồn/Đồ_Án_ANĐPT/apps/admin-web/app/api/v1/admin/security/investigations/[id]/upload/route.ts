import { forwardAdminUpload } from '../../../../../../../upload-forwarder';
export const runtime = 'nodejs';
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(id))
    return Response.json({ message: 'ID điều tra không hợp lệ.' }, { status: 400 });
  return forwardAdminUpload(request, '/api/v1/admin/security/investigations/' + id + '/upload', 50);
}
