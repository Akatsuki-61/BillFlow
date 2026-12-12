/** Scope app-wide shortcuts to the workspace while no modal owns the keyboard. */
export function hasActiveModal() {
  return Boolean(document.querySelector(
    'dialog[open], [aria-modal="true"]:not([inert])',
  ));
}
