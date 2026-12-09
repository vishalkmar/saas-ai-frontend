import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';

import { api } from '@/lib/api-client.js';

/**
 * The public website's settings (Phase 41): company, contact, logo, theme and
 * which legal pages exist. Served without sign-in by GET /v1/public/site and
 * edited on the admin Site Configuration screen.
 */

/** What the site shows if the API cannot be reached: the same defaults the server has. */
export const SITE_FALLBACK = {
  company: {
    name: 'Nexatech Innovation',
    productName: 'Agent Platform',
    tagline: 'AI agents, bots and automations — trained on your business, live on every channel.',
  },
  contact: {
    email: 'info@nexatechinnovation.in',
    phone: '+91 9540 792 427',
    whatsapp: '919540792427',
    address: 'R-11 Welcome Shahdara, North East Delhi-110053, India',
  },
  theme: { brandColor: '#4d5d2a' },
  legal: {
    privacy: { title: 'Privacy Policy', available: false },
    terms: { title: 'Terms and Conditions', available: false },
    refund: { title: 'Refund Policy', available: false },
  },
  logoUrl: null,
};

export const siteKeys = {
  public: ['site', 'public'],
  legal: (slug) => ['site', 'legal', slug],
  admin: ['site', 'admin'],
};

/** The site settings, or the fallback while they load or if they cannot. */
export function useSite() {
  const query = useQuery({
    queryKey: siteKeys.public,
    queryFn: ({ signal }) => api.get('/public/site', { signal }).then((payload) => payload.data),
    staleTime: 60_000,
    retry: 1,
  });
  return query.data ?? SITE_FALLBACK;
}

/** The logo's URL: served by the API under /v1, the same origin the client calls. */
export function logoSrc(logoUrl) {
  return logoUrl || null;
}

/** wa.me link with a message already typed. */
export function whatsappLink(number, text = '') {
  const digits = String(number ?? '').replace(/\D/g, '');
  if (!digits) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

// -----------------------------------------------------------------------------
// The brand colour (Phase 41)
// -----------------------------------------------------------------------------

/** sRGB hex → OKLCH, the space the design tokens are written in. */
export function hexToOklch(hex) {
  const value = /^#?([0-9a-f]{6})$/i.exec(hex ?? '')?.[1];
  if (!value) return null;
  const channel = (i) => {
    const c = parseInt(value.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = [channel(0), channel(2), channel(4)];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.sqrt(A * A + B * B);
  let H = (Math.atan2(B, A) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { l: L, c: C, h: H };
}

// The lightness and chroma of each step, from the default tokens in
// styles/index.css. A new brand colour keeps these, and changes the hue (and
// how saturated it is), so every contrast pair measured there still holds.
const LIGHT = {
  50: [0.97, 0.02],
  100: [0.93, 0.045],
  300: [0.78, 0.115],
  500: [0.58, 0.19],
  600: [0.51, 0.2],
  700: [0.44, 0.18],
  900: [0.29, 0.11],
};
const DARK = {
  50: [0.27, 0.06],
  100: [0.33, 0.08],
  300: [0.5, 0.13],
  500: [0.6, 0.17],
  600: [0.52, 0.19],
  700: [0.46, 0.18],
  900: [0.9, 0.04],
};
const LINK = { light: [0.51, 0.2], dark: [0.78, 0.11] };
const LINK_HOVER = { light: [0.44, 0.18], dark: [0.86, 0.08] };

/** CSS for the brand scale in both themes, or '' for the default colour. */
export function brandCss(hex) {
  const colour = hexToOklch(hex);
  if (!colour) return '';
  // A grey stays grey; a vivid colour is held to the default's saturation.
  const strength = Math.min(colour.c / 0.2, 1.2);
  const step = ([l, c]) => `oklch(${l} ${(c * strength).toFixed(3)} ${colour.h.toFixed(1)})`;
  const block = (scale, side) =>
    [
      ...Object.entries(scale).map(([name, value]) => `--color-brand-${name}: ${step(value)};`),
      `--color-link: ${step(LINK[side])};`,
      `--color-link-hover: ${step(LINK_HOVER[side])};`,
    ].join(' ');
  // The website's deep band: dark in both themes, in the brand's hue.
  const deep = (l) =>
    `--color-site-deep: oklch(${l} ${(0.05 * Math.min(strength, 1.6)).toFixed(3)} ${colour.h.toFixed(1)});`;
  return `:root, :root[data-theme='light'] { ${block(LIGHT, 'light')} ${deep(0.34)} } :root[data-theme='dark'] { ${block(DARK, 'dark')} ${deep(0.3)} }`;
}

/** The colour styles/index.css is written in: nothing to inject for it. */
const TOKEN_COLOUR = '#4f46e5';

/** Mounted once: keeps the brand colour in step with the site settings. */
export function SiteTheme() {
  const site = useSite();
  const colour = site.theme?.brandColor;
  useEffect(() => {
    applyBrandColor(colour);
  }, [colour]);
  return null;
}

/** Put the brand colour on the page now: also used by the theme screen's preview. */
export function applyBrandColor(hex) {
  const id = 'site-brand-colour';
  let tag = document.getElementById(id);
  // The stylesheet's own tokens are this indigo; any other colour is injected.
  const css = !hex || hex.toLowerCase() === TOKEN_COLOUR ? '' : brandCss(hex);
  if (!css) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement('style');
    tag.id = id;
    document.head.appendChild(tag);
  }
  tag.textContent = css;
}
