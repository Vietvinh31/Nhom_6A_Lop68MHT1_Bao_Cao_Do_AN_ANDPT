import { NextRequest, NextResponse } from 'next/server';
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set('x-comngon-portal', 'admin');
  return NextResponse.next({ request: { headers } });
}
// Multipart routes use their own streaming handler and enforce the same admin identity.
export const config = {
  matcher: '/api/((?!v1/admin/(?:episodes|security/investigations)/[^/]+/upload/?$).*)',
};
