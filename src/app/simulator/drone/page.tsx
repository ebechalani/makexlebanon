import type { Metadata } from 'next';
import { site } from '@content/site';
import { DroneLoader } from '@/simulator/ui/drone/DroneLoader';

const PATH = '/simulator/drone';
const TITLE = 'Drone simulator — fly by hand or with blocks';
// (no title, sentence or level name of an example here: the guard of the examples reads this page -
// see src/simulator/members/client-guard.test.ts)
const DESCRIPTION =
  'Fly a drone through the four windows of the MakeX Lebanon Season 2027 drone field, make the three red balls ' +
  'fall and land on the helipad: by hand with the keys or two on-screen sticks, or with a program of blocks that ' +
  'flies it for you, scored as the draft rules propose, a coded run doubled. Free, in the browser.';

/**
 * The site's share card (src/app/opengraph-image.tsx). A page that sets its own `openGraph`
 * no longer inherits that picture, so it is named here again.
 */
const SHARE_IMAGE = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: `${site.name} — national robotics competition`,
};

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PATH },
  openGraph: {
    type: 'website',
    locale: site.locale,
    siteName: site.name,
    url: PATH,
    title: TITLE,
    description: DESCRIPTION,
    images: [SHARE_IMAGE],
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: DESCRIPTION,
    images: [SHARE_IMAGE],
  },
};

/**
 * The page itself is rendered on the server (title row and loading message); the simulator
 * inside it runs in the browser only. It fills the window under the site header, so this page
 * has no PageHero: its heading and breadcrumb are the simulator's slim title row.
 */
export default function DroneSimulatorPage() {
  return <DroneLoader />;
}
