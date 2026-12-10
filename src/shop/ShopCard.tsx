import Image from 'next/image';
import { cardLines, shopText, type ShopMap } from '@content/shop';
import { site } from '@content/site';
import { Badge } from '@/components/ui';
import { AddButtons } from './AddButtons';
import { CardFeedback } from './CardFeedback';

/**
 * The watermark's two tones: a light fill that shows on dark lines and colours, edged with a thin
 * dark halo that shows on white. Light on every mat, never hiding it.
 */
const WATERMARK =
  'text-white/75 [text-shadow:0_0_1px_rgb(5_8_15/0.55),0_0_2px_rgb(5_8_15/0.35),0_1px_6px_rgb(5_8_15/0.25)]';

/**
 * One map of the field map shop, drawn on the server: the picture with its watermark (only when the
 * map has a picture: a map without one has no picture block and no watermark), the title, the ages
 * and platform, what the map is for, what comes with it (cardLines) and its price, or "Price from
 * the organiser" and no amount at all for a map at the organiser's price. Only the two Add buttons
 * and the line under them run in the browser.
 */
export function ShopCard({ map }: { map: ShopMap }) {
  return (
    <li data-shop-card={map.id} className="flex flex-col overflow-hidden rounded-card bg-white ring-1 ring-slate-200/80">
      {map.picture ? (
        <div className="bg-slate-100 p-5">
          <div className="relative mx-auto w-full max-w-xs">
            {/* (lazy-loaded, never preloaded: the first screen is the hero's text and the scripts that make Add work) */}
            <Image
              src={map.picture.src}
              alt={map.picture.alt}
              width={2500}
              height={2500}
              sizes="20rem"
              draggable={false}
              className="aspect-square w-full rounded-md bg-white ring-1 ring-slate-300"
            />
            {/* The watermark asked by the organiser, drawn over the picture (the image files are unchanged). A right-click still reaches the picture. */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex select-none items-center justify-center overflow-hidden rounded-md">
              <span data-shop-watermark="" className={`-rotate-30 whitespace-nowrap text-xl font-semibold tracking-wide sm:text-2xl ${WATERMARK}`}>
                {shopText.card.watermark(site.name)}
              </span>
            </span>
          </div>
        </div>
      ) : null}

      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-xl text-ink-900">{map.title}</h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {map.ages.map((age) => (
            <Badge key={`age-${age}`} tone="neutral">
              {age}
            </Badge>
          ))}
          {map.platforms.map((platform) => (
            <Badge key={`platform-${platform}`} tone="neutral">
              {platform}
            </Badge>
          ))}
        </div>
        <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-600 text-pretty">
          {cardLines(map, site.name).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
        {/* (at the bottom of the card: the buttons of two cards side by side are level) */}
        <div className="mt-auto pt-4">
          {/* (on a narrow card the line breaks after the dot, never inside "$75 with a frame") */}
          <p>
            <span className="text-lg font-semibold text-ink-900">{shopText.card.price(map.price)}</span>
            {map.price === null ? null : (
              <span className="text-base font-normal text-ink-600">
                {' · '}
                <span className="whitespace-nowrap">{shopText.card.priceWithFrame(map.price)}</span>
              </span>
            )}
          </p>
          <AddButtons product={map.id} />
          <CardFeedback product={map.id} />
        </div>
      </div>
    </li>
  );
}
