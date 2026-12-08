import { UserPortal } from '../portal';
import { Suspense } from 'react';
export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="empty" role="status">
          Đang tải ComNgon…
        </div>
      }
    >
      <UserPortal />
    </Suspense>
  );
}
