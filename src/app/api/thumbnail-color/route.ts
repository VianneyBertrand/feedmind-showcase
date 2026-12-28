import { NextRequest, NextResponse } from 'next/server';
import { getAverageColor } from 'fast-average-color-node';
import { fetchQuery, fetchMutation } from 'convex/nextjs';
import { api } from '../../../../convex/_generated/api';
import { internalSecret } from '@/lib/internal-secret';

const COLOR_VERSION = 5;

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  h /= 360;
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
}

function srgbToLinear(v: number): number {
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function perceivedLuminance(r: number, g: number, b: number): number {
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Normalize: keep original hue & saturation (color fidelity),
 * but adjust lightness so all colors have the same perceived luminance.
 */
function normalizeColor(r: number, g: number, b: number): string {
  const [h, s] = rgbToHsl(r, g, b);
  const TARGET = 0.18;

  // Achromatic → neutral gray at target luminance
  if (s < 0.06) {
    // For gray: luminance = srgbToLinear(v), solve for v
    // Approximate with gamma: v = TARGET^(1/2.2)
    const v = Math.pow(TARGET, 1 / 2.2);
    return rgbToHex(v, v, v);
  }

  // Binary search for L that gives target perceived luminance
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    const [cr, cg, cb] = hslToRgb(h, s, mid);
    if (perceivedLuminance(cr, cg, cb) < TARGET) lo = mid;
    else hi = mid;
  }

  const [fr, fg, fb] = hslToRgb(h, s, (lo + hi) / 2);
  return rgbToHex(fr, fg, fb);
}

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

export async function GET(request: NextRequest): Promise<NextResponse> {
  const videoId = request.nextUrl.searchParams.get('videoId');

  if (!videoId || !VIDEO_ID_REGEX.test(videoId)) {
    return NextResponse.json({ hex: null }, { status: 200 });
  }

  // Try Convex cache (non-blocking)
  const cacheKey = `${videoId}_v${COLOR_VERSION}`;
  try {
    const cached = await fetchQuery(api.cache.thumbnailColors.get, { videoId: cacheKey, secret: internalSecret() });
    if (cached) {
      return NextResponse.json(
        { hex: cached },
        { headers: { 'Cache-Control': 'public, max-age=604800' } }
      );
    }
  } catch (err) {
    // Non-fatal: compute the color instead.
    console.warn(`[thumbnail-color] cache read failed for ${videoId}:`, err instanceof Error ? err.message : err);
  }

  try {
    const url = `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`;
    const res = await fetch(url);

    if (!res.ok) {
      return NextResponse.json({ hex: null }, { status: 200 });
    }

    const buffer = Buffer.from(await res.arrayBuffer());
    const color = await getAverageColor(buffer);
    const hex = normalizeColor(color.value[0], color.value[1], color.value[2]);

    fetchMutation(api.cache.thumbnailColors.set, { videoId: cacheKey, hex, secret: internalSecret() }).catch((err) => {
      console.warn(`[thumbnail-color] cache write failed for ${videoId}:`, err instanceof Error ? err.message : err);
    });

    return NextResponse.json(
      { hex },
      { headers: { 'Cache-Control': 'public, max-age=604800' } }
    );
  } catch (err) {
    // The client falls back to its neutral color on `hex: null`.
    console.warn(`[thumbnail-color] color extraction failed for ${videoId}:`, err instanceof Error ? err.message : err);
    return NextResponse.json({ hex: null }, { status: 200 });
  }
}
