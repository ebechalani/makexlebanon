'use client';

/**
 * The Drone simulator on a page (design 6.1): its loading screen and, through a dynamic import,
 * the screen itself.
 *
 * The screen draws on canvases, flies with the browser's clock and keeps what it remembers in the
 * browser: it has nothing to show without a browser, so it is not drawn on the server (ssr: false).
 * Until its code has arrived the page shows the loading screen - the frame of the page, the title
 * row and a spinner - which the server does draw, so the page never stands empty.
 *
 * ('use client': a page file is a Server Component, and `ssr: false` may only be asked for in a
 * Client Component.)
 */
import dynamic from 'next/dynamic';
import { PAGE_FRAME } from '../page-frame';
import { TitleBar } from '../TitleBar';
import { DRONE_WORDS } from './words';

function LoadingScreen() {
  return (
    <div className={PAGE_FRAME}>
      <TitleBar title="Drone" robot="manual or coded" wrapOnPhone />
      <div className="flex flex-1 items-center justify-center p-6" role="status">
        <div className="flex items-center gap-3 text-ink-600">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-slate-300 border-t-brand-600" aria-hidden="true" />
          <span className="text-sm font-semibold">{DRONE_WORDS.loading}</span>
        </div>
      </div>
    </div>
  );
}

const DroneSimulator = dynamic(() => import('./DroneSimulator'), { ssr: false, loading: () => <LoadingScreen /> });

export function DroneLoader() {
  return <DroneSimulator />;
}
