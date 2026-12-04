'use client';

import { useEffect, useRef, useState, type ChangeEvent, type MouseEvent } from 'react';
import { site } from '@content/site';
import { shop, shopText } from '@content/shop';
import { announce, buyerErrors, isLongLink, orderMessage, whatsappUrl, type Buyer } from './cart';
import { say } from './LiveRegion';
import { orderStore, useOrder } from './order-store';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';
const NO_BUYER: Buyer = { name: '', school: '', city: '', note: '' };
const LABEL = 'block text-sm font-semibold text-ink-900';
const HINT = 'mt-1 text-sm text-ink-500';
/** 16 px text (iOS does not zoom), 44 px tall; the edge colour is added per field (ink-400, or cedar-600 for the error). */
const FIELD = `mt-1 block min-h-11 w-full rounded-lg bg-white px-3 py-2 text-base text-ink-900 ring-inset ${FOCUS}`;
/** 48 px tall; the side padding is narrower below 640 px, so that "Send the order on WhatsApp" stays on one line on a 360 px phone. */
const SEND =
  'inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-3 text-base font-semibold text-white sm:px-5 ' +
  `transition-colors hover:bg-emerald-800 ${FOCUS}`;

/** The phone number as a tel: link. */
function PhoneLink() {
  return (
    <a href={`tel:${site.contact.phoneHref}`} className={`whitespace-nowrap font-semibold text-brand-700 underline underline-offset-4 hover:no-underline ${FOCUS}`}>
      {site.contact.phone}
    </a>
  );
}

/** A small chat bubble beside "Send the order on WhatsApp" (not the WhatsApp logo). */
function ChatIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5 shrink-0">
      <path d="M10 3.5c-3.9 0-7 2.7-7 6 0 1.4.6 2.8 1.6 3.8L4 16.5l3.4-1.3c.8.3 1.7.4 2.6.4 3.9 0 7-2.7 7-6s-3.1-6.1-7-6.1Z" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * "Your details" (section#details), drawn only while the order has lines: the four fields, the
 * agreement line, the Send link with its hint (and the long-message line when the link is long),
 * the message as it will be sent, the help line, and the after-send panel. The fields live in
 * this component's state only: they are never stored, and they stay while the component is on
 * the page (even when every line is removed and a map added again); only "Start a new order"
 * clears them.
 */
export function OrderDetails() {
  const cart = useOrder();
  const [buyer, setBuyer] = useState<Buyer>(NO_BUYER);
  const [showErrors, setShowErrors] = useState(false);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  // (whether the message is shown: its control then reads "Hide the WhatsApp message")
  const [previewOpen, setPreviewOpen] = useState(false);
  const nameField = useRef<HTMLInputElement>(null);
  const sentPanel = useRef<HTMLDivElement>(null);
  const sentHeading = useRef<HTMLHeadingElement>(null);
  const focusSentHeading = useRef(false);

  const message = orderMessage(cart, buyer);
  const href = whatsappUrl(site.contact.phoneHref, message);
  const errors = buyerErrors(buyer);
  const nameError = showErrors ? errors.name : undefined;
  // Any change to the order or to a field changes the message, and the Send link comes back.
  const sent = sentMessage === message;

  // The after-send panel's heading takes the focus once, right after a send (not when the panel
  // comes back because a field was changed back to what was sent). The whole panel is scrolled into
  // view first, only as far as needed: a focus alone scrolls only when the heading is off the screen,
  // and Send pressed low on the screen left "Open WhatsApp again" below it.
  useEffect(() => {
    if (!focusSentHeading.current) return;
    focusSentHeading.current = false;
    if (!sent) return;
    sentPanel.current?.scrollIntoView({ block: 'nearest' });
    sentHeading.current?.focus({ preventScroll: true });
  });

  if (cart.length === 0) return null;

  const words = shopText.details;
  const change = (field: keyof Buyer) => (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value } = event.target;
    setBuyer((current) => ({ ...current, [field]: value }));
  };

  const onSend = (event: MouseEvent<HTMLAnchorElement>) => {
    if (Object.keys(errors).length > 0) {
      event.preventDefault();
      setShowErrors(true);
      nameField.current?.focus();
      return;
    }
    // The link stays on the page until the browser has taken the click; then the panel replaces it.
    setTimeout(() => {
      focusSentHeading.current = true;
      setSentMessage(message);
    }, 0);
  };

  const onRestart = () => {
    orderStore.update(() => []);
    setBuyer(NO_BUYER);
    setShowErrors(false);
    setSentMessage(null);
    document.getElementById('order-heading')?.focus();
    say(announce.emptied());
  };

  return (
    <section id="details" aria-labelledby="details-heading" className="max-w-xl rounded-card bg-white p-5 ring-1 ring-slate-200 lg:mt-12 lg:max-w-none">
      <h2 id="details-heading" tabIndex={-1} className="text-xl text-ink-900">
        {words.heading}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-600">{words.intro}</p>

      <form aria-labelledby="details-heading" noValidate onSubmit={(event) => event.preventDefault()} className="mt-5 space-y-5">
        <div>
          <label htmlFor="shop-name" className={LABEL}>
            {words.name}
          </label>
          <input
            ref={nameField}
            id="shop-name"
            name="name"
            type="text"
            dir="auto"
            autoComplete="name"
            aria-required="true"
            maxLength={shop.limits.name}
            value={buyer.name}
            onChange={change('name')}
            aria-invalid={nameError ? 'true' : undefined}
            aria-describedby={nameError ? 'shop-name-error' : undefined}
            className={`${FIELD} ${nameError ? 'ring-2 ring-cedar-600' : 'ring-1 ring-ink-400'}`}
          />
          {nameError ? (
            <p id="shop-name-error" className="mt-1 text-sm font-semibold text-cedar-600">
              {nameError}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor="shop-school" className={LABEL}>
            {words.school}
          </label>
          <input
            id="shop-school"
            name="school"
            type="text"
            dir="auto"
            autoComplete="organization"
            maxLength={shop.limits.school}
            value={buyer.school}
            onChange={change('school')}
            className={`${FIELD} ring-1 ring-ink-400`}
          />
        </div>

        <div>
          <label htmlFor="shop-city" className={LABEL}>
            {words.city}
          </label>
          <input
            id="shop-city"
            name="city"
            type="text"
            dir="auto"
            autoComplete="address-level2"
            maxLength={shop.limits.city}
            value={buyer.city}
            onChange={change('city')}
            aria-describedby="shop-city-hint"
            className={`${FIELD} ring-1 ring-ink-400`}
          />
          <p id="shop-city-hint" className={HINT}>
            {words.cityHint}
          </p>
        </div>

        <div>
          <label htmlFor="shop-note" className={LABEL}>
            {words.note}
          </label>
          <textarea
            id="shop-note"
            name="note"
            dir="auto"
            rows={3}
            autoComplete="off"
            maxLength={shop.limits.note}
            value={buyer.note}
            onChange={change('note')}
            aria-describedby="shop-note-hint"
            className={`${FIELD} ring-1 ring-ink-400`}
          />
          <div className="mt-1 flex items-start justify-between gap-3">
            <p id="shop-note-hint" className="text-sm text-ink-500">
              {words.noteHint}
            </p>
            {/* (the same units as maxLength) */}
            <span aria-hidden="true" className="shrink-0 text-sm tabular-nums text-ink-500">
              {words.counter(buyer.note.length, shop.limits.note)}
            </span>
          </div>
        </div>
      </form>

      <p id="shop-accept" className="mt-6 text-sm leading-relaxed text-ink-600">
        {shopText.send.accept}
      </p>

      {sent ? (
        <div ref={sentPanel} data-shop-sent="" className="mt-3 rounded-lg bg-emerald-50 p-4 ring-1 ring-inset ring-emerald-200">
          <h3 ref={sentHeading} tabIndex={-1} className="text-base text-ink-900">
            {shopText.sent.heading}
          </h3>
          <p className="mt-2 text-sm leading-relaxed text-ink-600">{shopText.sent.only}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-600">{shopText.sent.reply}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-600">
            {shopText.sent.notOpened} <PhoneLink />.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            {/* (the panel only appears once the name passed: no check here) */}
            <a href={href} target="_blank" rel="noopener noreferrer" aria-describedby="shop-accept" className={SEND}>
              <ChatIcon />
              {shopText.sent.again}
            </a>
            <button
              type="button"
              onClick={onRestart}
              className={`inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-white px-5 py-2 text-sm font-semibold text-brand-700 ring-1 ring-inset ring-brand-700 transition-colors hover:bg-brand-50 ${FOCUS}`}
            >
              {shopText.sent.restart}
            </button>
          </div>
        </div>
      ) : (
        <>
          <a
            data-shop-send=""
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-describedby="shop-accept shop-send-hint"
            onClick={onSend}
            className={`mt-3 ${SEND}`}
          >
            <ChatIcon />
            {shopText.send.link}
          </a>
          <p id="shop-send-hint" className="mt-2 text-sm leading-relaxed text-ink-500">
            {shopText.send.hint}
          </p>
          {isLongLink(href) ? (
            <p data-shop-long="" className="mt-2 text-sm leading-relaxed text-ink-600">
              {shopText.longMessage}
            </p>
          ) : null}
        </>
      )}

      <details data-shop-preview="" className="mt-4" onToggle={(event) => setPreviewOpen(event.currentTarget.open)}>
        <summary className={`cursor-pointer rounded-md py-3 text-sm font-semibold text-brand-700 ${FOCUS}`}>
          {previewOpen ? shopText.send.previewHide : shopText.send.preview}
        </summary>
        {/* (the message exactly as the link carries it, with the * of WhatsApp's bold) */}
        <p className="mt-1 text-sm leading-relaxed text-ink-500">{shopText.send.previewBold}</p>
        <pre className="mt-2 whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-4 font-sans text-sm leading-relaxed text-ink-800 ring-1 ring-inset ring-slate-200 [unicode-bidi:plaintext]">
          {message}
        </pre>
      </details>

      <p className="mt-2 hidden text-sm leading-relaxed text-ink-500 lg:block">
        {shopText.send.help} <PhoneLink />.
      </p>
    </section>
  );
}
