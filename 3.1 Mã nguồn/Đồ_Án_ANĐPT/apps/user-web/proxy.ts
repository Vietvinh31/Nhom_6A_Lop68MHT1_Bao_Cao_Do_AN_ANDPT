import { NextRequest, NextResponse } from 'next/server';
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set('x-comngon-portal', 'user');
  return NextResponse.next({ request: { headers } });
}
export const config = { matcher: '/api/:path*' };
