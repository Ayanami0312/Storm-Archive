import type { MouseEvent } from 'react';

/**
 * Keeps a tap on a button from moving the focus there.
 *
 * On Android the browser answers every change of focus by looking for the next and the previous text field, up to
 * fifty stops each way. In a long volume that search lays out all the text away from the screen, which held every
 * tap up for about two seconds. Clicks still arrive; mouse and keyboard keep their focus.
 */
export function tapWithoutFocus(event: MouseEvent): void {
  const source = (event.nativeEvent as unknown as { sourceCapabilities?: { firesTouchEvents: boolean } | null }).sourceCapabilities;
  if (!source?.firesTouchEvents) return;
  // Leaving a text field must still move the focus, or the on-screen keyboard would stay.
  if (document.activeElement?.matches('input, textarea, select')) return;
  if ((event.target as Element).closest('button, a, summary')) event.preventDefault();
}
