import type { ReactNode, Ref } from 'react';

/** The one primary action on a page: a ticket with its stub. */
export function Ticket({
  label,
  stub,
  onClick,
  disabled,
  ref,
}: {
  label: ReactNode;
  stub: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ref?: Ref<HTMLButtonElement>;
}) {
  return (
    <button className="ticket" onClick={onClick} disabled={disabled} ref={ref} type="button">
      <b>{label}</b>
      <span>{stub}</span>
    </button>
  );
}
