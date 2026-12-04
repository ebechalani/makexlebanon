import type { Metadata } from 'next';
import { shopMaps, shopText } from '@content/shop';
import { site } from '@content/site';
import { PageHero } from '@/components/PageHero';
import { Section } from '@/components/ui';
import { LiveRegion } from '@/shop/LiveRegion';
import { OrderDetails } from '@/shop/OrderDetails';
import { OrderLines } from '@/shop/OrderLines';
import { PhoneBar } from '@/shop/PhoneBar';
import { ShopCard } from '@/shop/ShopCard';

const PATH = '/shop';
const TITLE = shopText.page.title;
const DESCRIPTION = shopText.page.description(shopMaps().map((map) => map.name));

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
 * The field map shop (README, "The field map shop (/shop)"). The page is static: the server draws
 * the hero with its steps, the cards, the notice and the shell of "Your order"; small client
 * islands keep the order (in the tab's sessionStorage) and write the WhatsApp message. Nothing is
 * paid or stored on a server: the buyer sends the order from WhatsApp.
 */
export default function ShopPage() {
  const maps = shopMaps();
  // the year of the build, as in the footer's line
  const year = new Date().getFullYear();
  const words = shopText.page;

  return (
    <>
      <PageHero
        eyebrow={words.eyebrow}
        title={words.title}
        lead={words.lead}
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: words.title }]}
      >
        <h2 className="sr-only">{words.stepsHeading}</h2>
        <ol className="grid max-w-4xl gap-3 sm:grid-cols-3">
          {words.steps.map((step, index) => (
            <li
              key={step}
              className="flex gap-3 rounded-card bg-white/5 p-4 text-sm leading-relaxed text-white/80 ring-1 ring-inset ring-white/10"
            >
              <span
                aria-hidden="true"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white"
              >
                {index + 1}
              </span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </PageHero>

      <Section>
        {/* (in this order for phones, the keyboard and screen readers: the maps and the notice, then the order, then the details) */}
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-10 lg:gap-y-0">
          <div>
            <h2 id="maps-heading" className="text-2xl text-ink-900 sm:text-3xl">
              {words.mapsHeading}
            </h2>
            <ul aria-labelledby="maps-heading" className="mt-6 grid gap-6 md:grid-cols-2">
              {maps.map((map) => (
                <ShopCard key={map.id} map={map} />
              ))}
            </ul>

            <section aria-labelledby="rights-heading" className="mt-10 rounded-card bg-slate-50 p-6 ring-1 ring-inset ring-slate-200">
              <h2 id="rights-heading" className="text-lg text-ink-900">
                {shopText.rightsHeading}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{shopText.rightsNotice(year, site.name)}</p>
            </section>
          </div>

          <section
            id="order"
            aria-labelledby="order-heading"
            data-shop-order=""
            className="max-w-xl rounded-card bg-white p-5 ring-1 ring-slate-200 lg:row-span-2 lg:max-w-none lg:self-start"
          >
            <h2 id="order-heading" tabIndex={-1} className="text-xl text-ink-900">
              {shopText.order.heading}
            </h2>
            <noscript>
              <p className="mt-3 text-sm leading-relaxed text-ink-600">
                {shopText.order.noscript}{' '}
                <a href={`tel:${site.contact.phoneHref}`} className="font-semibold text-brand-700 underline underline-offset-4">
                  {site.contact.phone}
                </a>
                .
              </p>
            </noscript>
            <OrderLines />
          </section>

          <OrderDetails />
        </div>
      </Section>

      <PhoneBar />
      <LiveRegion />
    </>
  );
}
