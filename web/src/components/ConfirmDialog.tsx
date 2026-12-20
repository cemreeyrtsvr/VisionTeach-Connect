// Modal confirmation (react-aria Dialog): focus is trapped, Escape cancels, focus returns to the trigger.
// Controlled: <ConfirmDialog isOpen={open} onOpenChange={setOpen} title="…" onConfirm={…} />
import type { ReactNode } from 'react';
import { Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { Button } from './Button';

export type ConfirmDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** danger: destructive action (delete, log out devices). */
  tone?: 'default' | 'danger';
  loading?: boolean;
  /** Shown inside the dialog (role=alert) when onConfirm failed; the dialog stays open. */
  error?: string | null;
  onConfirm: () => void | Promise<void>;
};

export function ConfirmDialog({ isOpen, onOpenChange, title, children, confirmLabel = 'Evet', cancelLabel = 'Vazgeç', tone = 'default', loading, error, onConfirm }: ConfirmDialogProps) {
  return (
    <ModalOverlay className="modal-overlay" isOpen={isOpen} onOpenChange={onOpenChange} isDismissable>
      <Modal className="modal">
        <Dialog role="alertdialog" className="dialog">
          {({ close }) => (
            <>
              <Heading slot="title">{title}</Heading>
              {children && <div className="dialog-body">{children}</div>}
              {error && <p className="err" role="alert">{error}</p>}
              <div className="actions">
                <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={loading}
                  onClick={async () => { try { await onConfirm(); close(); } catch { /* caller shows error */ } }}>{confirmLabel}</Button>
                {/* Safe choice gets focus first; destructive actions need a deliberate move. */}
                {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
                <Button variant="ghost" onClick={close} autoFocus>{cancelLabel}</Button>
              </div>
            </>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
