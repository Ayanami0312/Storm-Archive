/** Drag region for the frameless desktop window; the app name sits in the bar below. */
export function WindowTitleBar() {
  const desktop = window.stormDesktop;
  if (!desktop?.isDesktop || !desktop.customTitlebar) return null;
  return <div className="window-titlebar" aria-hidden="true" />;
}
