"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { openExternalLink } from "@/lib/deliveryUrl";
import { renderInvoiceTemplate } from "@/lib/invoice-templates/engine";
import type { InvoicePdfPayload } from "@/lib/invoice-templates/types";

interface InvoiceShadowPreviewProps {
  payload: InvoicePdfPayload;
}

const A4_WIDTH_PX = 794;
const PREVIEW_SCALE = 0.9;

export function InvoiceShadowPreview({ payload }: InvoiceShadowPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const shadowRef = useRef<ShadowRoot | null>(null);
  const [contentHeight, setContentHeight] = useState(1123);

  const rendered = useMemo(
    () =>
      renderInvoiceTemplate(payload, {
        logoSrc: "/brand/logo-white.png",
        mode: "preview",
      }),
    [payload],
  );

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!shadowRef.current) {
      shadowRef.current = host.shadowRoot ?? host.attachShadow({ mode: "open" });
    }
    const shadow = shadowRef.current;
    shadow.innerHTML = `<style>${rendered.styles}</style>${rendered.bodyHtml}`;

    const pageEl = shadow.querySelector<HTMLElement>(".inv-page");
    const measure = () => {
      if (pageEl) setContentHeight(Math.max(1123, pageEl.scrollHeight));
    };
    measure();

    const handleClick = (event: Event) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (href) {
        event.preventDefault();
        void openExternalLink(href);
      }
    };
    shadow.addEventListener("click", handleClick);

    const observer =
      pageEl && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(measure)
        : null;
    if (observer && pageEl) observer.observe(pageEl);

    return () => {
      shadow.removeEventListener("click", handleClick);
      observer?.disconnect();
    };
  }, [rendered]);

  return (
    <div
      className="relative overflow-hidden rounded-sm shadow-xl border border-black/10 bg-white select-text"
      style={{
        width: `${Math.round(A4_WIDTH_PX * PREVIEW_SCALE)}px`,
        height: `${Math.round(contentHeight * PREVIEW_SCALE)}px`,
        flexShrink: 0,
      }}
    >
      <div
        ref={hostRef}
        data-invoice-shadow-preview="true"
        data-template={payload.template}
        style={{
          width: `${A4_WIDTH_PX}px`,
          transformOrigin: "top left",
          transform: `scale(${PREVIEW_SCALE})`,
        }}
      />
    </div>
  );
}
