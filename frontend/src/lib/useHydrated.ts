import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * false in the server HTML and until React has taken over the page in the browser, then true.
 * Forms stay disabled until then: in Safari, text typed into a field before that moment was lost.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
