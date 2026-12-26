import { createPortal } from 'react-dom';
import { useToast } from '../state/ToastContext';
import { IconCheck, IconClose, IconInfo } from './Icons';

export function ToastHost() {
  const { toasts, dismiss } = useToast();
  if (toasts.length === 0) return null;
  return createPortal(
    <div className="toast-host" aria-live="polite" aria-atomic="false">
      {toasts.map((toast) => (
        <div className={`toast toast--${toast.tone}`} key={toast.id} role="status">
          <span className="toast__icon">
            {toast.tone === 'success' ? <IconCheck size={16} /> : <IconInfo size={16} />}
          </span>
          <span className="toast__message">{toast.message}</span>
          <button className="toast__close" onClick={() => dismiss(toast.id)} aria-label="关闭提示" type="button">
            <IconClose size={14} />
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
