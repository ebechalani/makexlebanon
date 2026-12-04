import { seasonMaps, shop, shopText } from '@content/shop';
import { Button, Section, SectionHeading } from '@/components/ui';

/**
 * The "Season 2027 field maps" block of /kits and /season/2027: one small card per map of the newest
 * season on sale, with its categories and platform, and the way to the field map shop. Drawn on the
 * server, with no pictures. The category lines are plain text, never links: the test of the season
 * page counts the links to the category pages (README, "The field map shop (/shop)").
 */
export function ShopMapsTeaser({ eyebrow }: { eyebrow: string }) {
  const maps = seasonMaps(shop.seasons[0].year);
  if (maps.length === 0) return null;

  return (
    <Section className="bg-slate-50">
      <SectionHeading eyebrow={eyebrow} title={shopText.teaser.title} lead={shopText.teaser.lead} />

      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {maps.map((map) => (
          <li key={map.id} data-shop-teaser={map.id} className="rounded-card bg-white p-5 ring-1 ring-slate-200">
            <h3 className="text-lg text-ink-900">{map.title}</h3>
            <div className="mt-2 space-y-1 text-sm leading-relaxed text-ink-600">
              {map.categories.map((category) => (
                <p key={category.name}>{shopText.teaser.category(category.name, category.ageRange)}</p>
              ))}
            </div>
            <p className="mt-2 text-sm text-ink-500">{map.platforms.join(', ')}</p>
          </li>
        ))}
      </ul>

      <div className="mt-8">
        {/* (never fetched ahead: the shop's script stays on the shop; NavLink in content/site.ts) */}
        <Button href="/shop" variant="secondary" prefetch={false}>
          {shopText.teaser.button}
        </Button>
      </div>
    </Section>
  );
}
