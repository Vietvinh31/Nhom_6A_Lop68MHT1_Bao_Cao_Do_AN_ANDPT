'use client';
import { Localized } from './i18n';
import * as Dialog from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
export function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  return (
    <Localized>
      {
        <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
          <Dialog.Portal>
            <Dialog.Overlay className="modal-overlay" />
            <Dialog.Content className={'modal ' + (wide ? 'wide' : '')}>
              <div className="section-title">
                <Dialog.Title>{title}</Dialog.Title>
                <Dialog.Close className="icon-button" aria-label="Đóng">
                  <X size={20} />
                </Dialog.Close>
              </div>
              <Dialog.Description className="sr-only">{title}</Dialog.Description>
              {children}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      }
    </Localized>
  );
}
