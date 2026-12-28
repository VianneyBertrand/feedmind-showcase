import { useEffect, type RefObject } from 'react';

export function useDigestLinks(
  frameRef: RefObject<HTMLIFrameElement | null>,
  opened: boolean,
  onPick: (videoId: string) => void
) {
  /**
   * The digest is iframed, so its "full summary" button can't be wired with
   * props. The frame is same-origin, so we listen on its document instead and
   * turn the anchor into an in-page action — the film never leaves the pane.
   *
   * Polled rather than hung off the iframe's `onLoad`: React attaches that
   * handler after the element is committed, and a response already in cache
   * can fire `load` before then. The recording lost the button that way — no
   * marker, no listener, and a click that fell through to a dead anchor.
   */
  useEffect(() => {
    if (!opened) return;
    const frame = frameRef.current;
    if (!frame) return;

    let doc: Document | null = null;
    const onClick = (ev: Event) => {
      const anchor = (ev.target as Element | null)?.closest?.(
        'a[href^="#summary-"], a[href^="#video-"]',
      );
      if (!anchor) return;
      ev.preventDefault();
      const id = anchor.getAttribute('href')?.replace(/^#(summary|video)-/, '');
      if (id) onPick(id);
    };

    const wire = () => {
      const d = frame.contentDocument;
      if (!d || d.readyState !== 'complete') return false;
      const cta = d.querySelector('a[href^="#summary-"]');
      if (!cta) return false;
      // `data-rec` est le seul contrat entre ce fichier et le scénario de
      // capture : la cible vit dans l'iframe, hors de portée des props.
      cta.setAttribute('data-rec', 'digest-cta');
      d.addEventListener('click', onClick);
      doc = d;
      return true;
    };

    const timer = wire() ? null : setInterval(() => wire() && clearInterval(timer!), 80);
    return () => {
      if (timer) clearInterval(timer);
      doc?.removeEventListener('click', onClick);
    };
  }, [frameRef, opened, onPick]);
}
