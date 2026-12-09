'use client';

import { useEffect, useRef } from 'react';
import { REFRESH_EVENT } from '@mojimoto/client';

export interface MojimotoEditProps {
  /** The delivery endpoint, e.g. `https://mojimoto.com/api/v1`. */
  endpoint: string;
  /** Project slug. */
  project: string;
  /** Addresses on your own site to call when somebody starts and stops editing, if it caches its pages. */
  enter?: string;
  exit?: string;
  /** The nonce for your content security policy, if it uses one. */
  nonce?: string;
  /** Fetch the page's content again in place. Without it, the page is reloaded. */
  onRefresh?: () => void;
}

/**
 * Lets people with a login edit the site from the site. Put it once in your
 * layout. Visitors get a script of a few hundred bytes and nothing else.
 *
 * ```tsx
 * <MojimotoEdit endpoint="https://mojimoto.com/api/v1" project="decentenergy" />
 * ```
 */
export function MojimotoEdit({ endpoint, project, enter, exit, nonce, onRefresh }: MojimotoEditProps): null {
  const refresh = useRef(onRefresh);

  useEffect(() => {
    refresh.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    const address = new URL('/edit.js', endpoint).toString();

    if (document.querySelector(`script[src="${address}"]`)) {
      return;
    }

    const script = document.createElement('script');

    script.src = address;
    script.async = true;
    script.dataset.project = project;

    if (enter) script.dataset.enter = enter;
    if (exit) script.dataset.exit = exit;
    if (nonce) script.nonce = nonce;

    document.head.appendChild(script);
  }, [endpoint, project, enter, exit, nonce]);

  useEffect(() => {
    const onEvent = (event: Event) => {
      if (refresh.current) {
        event.preventDefault();
        refresh.current();
      }
    };

    window.addEventListener(REFRESH_EVENT, onEvent);

    return () => window.removeEventListener(REFRESH_EVENT, onEvent);
  }, []);

  return null;
}
