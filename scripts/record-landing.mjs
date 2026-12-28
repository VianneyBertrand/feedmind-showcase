#!/usr/bin/env node
/**
 * Films the product clips.
 *
 * Playwright drives a real mouse over the real components
 * (`/landing/record/[pane]`) and the result is an asset the landing plays. Run
 * it whenever the feed, the summary window or the digest email change shape:
 *
 *     pnpm dev              # the set has to be served
 *     pnpm record:landing
 *
 * Three takes, each in both languages, into `public/landing/`:
 *   feed         desktop, on the landing
 *   feed-phone   the same screen on a phone, on the landing below 768 px
 *   mail         inbox, digest, click, summary page. Not on the landing, whose
 *                mail section is live; the portfolio takes its images from it.
 *
 * Each one comes as `.webm` (VP9 at 2×), `.mp4` (H.264 at 1×, for older
 * Safari) and `.webp` (poster).
 *
 * Playwright's own screencast cursor is not used: it comes with element
 * outlines and action titles. The pointer below is ours; on a phone it is a
 * fingertip that only shows on a tap.
 */

import { chromium } from '@playwright/test';
import { execFile } from 'node:child_process';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';
const ROOT = path.resolve(import.meta.dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'landing');
// One folder per run, so two takes can be filmed at the same time.
const RAW_DIR = path.join(ROOT, '.record-tmp', String(process.pid));

/**
 * The takes. Sizes are the landing frames' own ratios (`FeedShow.tsx`).
 *
 * `SCALE` is the context's `deviceScaleFactor`: the page runs at its real size,
 * so media queries and `vh` resolve as they do for a visitor, and the frames
 * come from `Page.captureScreenshot`, the one CDP capture that honours the
 * device scale. See `capture` for how that is made smooth.
 */
const TAKES = {
  feed: { route: 'feed', viewport: { width: 1280, height: 760 }, touch: false },
  'feed-phone': { route: 'feed', viewport: { width: 390, height: 720 }, touch: true },
  mail: { route: 'mail', viewport: { width: 1280, height: 760 }, touch: false },
};
const SCALE = Number(process.env.SCALE || 2);
/** Set by `shoot`, one take at a time. */
let VIEWPORT = TAKES.feed.viewport;
let TOUCH = false;

/**
 * Output cadence. 60 and not 30: the clips are mostly a pointer travelling and
 * text scrolling, and at 30 fps a scroll of reading speed steps visibly — the
 * line edges judder, which reads as a cheap recording more than any artefact.
 */
const FPS = 60;

/**
 * The take runs slower than the film. `captureScreenshot` at 2156×1120 is far
 * slower than the 60 fps the film plays at — measured 6–9 frames a second on a
 * GPU-less container, a few times that on a laptop. So the whole scene is played
 * in slow motion: CSS animations and transitions through CDP's
 * `Animation.setPlaybackRate`, and every duration the scenario controls (holds,
 * glides, scrolls) through `film()`.
 *
 * The rate is not a constant: `capture` measures what this machine sustains and
 * slows the scene until there are `FILM_FPS_TARGET` captured frames per film
 * second — enough that the 60 fps grid never repeats a frame in motion. A fast
 * machine films close to real time, a slow one takes longer; the clip is the
 * same. `RATE=…` forces it.
 *
 * What is NOT slowed is the app's own work — a fetch, a React render. Those just
 * happen faster on film, which is only ever flattering. The filmed components
 * run no timers that would show it (checked: the one `setTimeout` in
 * `FeedVideoCard` resets state after the dialog closes).
 */
const FILM_FPS_TARGET = 75;
let RATE = 1;

/** Film milliseconds → real milliseconds. */
const film = (ms) => ms / RATE;
const hold = (ms) => sleep(film(ms));

/** Couleur de marque du produit en sombre (`--accent-feedmind`, DESIGN.md). */
const ACCENT = '139, 164, 255';

const LOCALES = ['fr', 'en'];
const PANES = Object.keys(TAKES);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** `DEBUG=1` : chaque étape du scénario, horodatée — un plan bloqué dit où. */
const T0 = performance.now();
const step = (what) =>
  process.env.DEBUG && console.log(`    · ${((performance.now() - T0) / 1000).toFixed(1)}s ${what}`);

// ── Curseur dessiné ──────────────────────────────────────────────────────────

/**
 * Installed before any page script, in the top frame only.
 *
 * The pointer is tweened in-page with `requestAnimationFrame` rather than moved
 * one `page.mouse.move` at a time: a CDP round trip per frame jitters, and the
 * jitter is what the camera sees. The real mouse is moved separately, a few
 * times per glide, purely so `:hover` and clicks fire on the right element.
 *
 * Top frame only, but it still paints over the digest iframe — it is a fixed,
 * top-most element of the parent document, and the iframe is just a box below
 * it. Installing it inside the iframe as well would give us two cursors.
 *
 * What makes it read as a hand rather than a tween:
 * — a minimum-jerk profile (the curve human reaching movements follow) instead
 *   of a symmetric cubic, which lingers at both ends like a slide transition;
 * — a slight arc: nobody moves a mouse in a ruler-straight line;
 * — the arrow turns into a pointing hand over anything clickable, read from the
 *   element's own computed `cursor`, iframe included — exactly as a browser does;
 * — a click is a press: the pointer sinks, the ring leaves from the hotspot.
 */
const CURSOR_SCRIPT = ([accent, touch]) => {
  if (window.top !== window) return;

  const install = () => {
    const style = document.createElement('style');
    style.textContent =
      // Le badge d'erreurs de `next dev` est un élément de la page : sans ça il
      // finit dans le film. Filmer un build de prod l'évite aussi, mais itérer
      // sur le scénario est bien plus rapide en dev.
      'nextjs-portal,[data-nextjs-toast]{display:none!important}' +
      // Le plateau couvre la navbar du layout racine en `z-[9999]` ; la modale
      // de résumé est un portail Radix en `z-50`, donc passerait DESSOUS.
      '[data-slot="dialog-overlay"],[data-slot="dialog-content"]{z-index:10000!important}' +
      // Le fil défile pendant la séquence : sans ça, une barre de défilement
      // apparaît sur le bord droit du produit filmé.
      '*{scrollbar-width:none!important}*::-webkit-scrollbar{display:none!important}';
    document.documentElement.appendChild(style);

    const layer = document.createElement('div');
    layer.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;pointer-events:none;overflow:hidden';

    const SIZE = 22;
    const shadow = 'filter:drop-shadow(0 1.5px 2.5px rgba(0,0,0,.45))';
    // Pointe de flèche et bout de l'index : c'est ce point-là qui « clique ».
    const ARROW_HOT = { x: 5, y: 2.5 };
    const HAND_HOT = { x: 9.5, y: 2 };
    const arrow =
      `<svg width="${SIZE}" height="${SIZE}" viewBox="0 0 24 24" style="display:block;${shadow}">` +
      '<path d="M5 2.5 L5 18.5 L9.2 14.6 L11.9 20.6 L14.6 19.4 L11.9 13.6 L17.6 13.4 Z" ' +
      'fill="#fff" stroke="#111" stroke-width="1.2" stroke-linejoin="round"/></svg>';
    const hand =
      `<svg width="${SIZE}" height="${SIZE}" viewBox="0 0 24 24" style="display:block;${shadow}">` +
      '<path d="M8 3.5a1.5 1.5 0 0 1 3 0V10a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v1' +
      'a1.5 1.5 0 0 1 3 0v4.5c0 3-2.2 5.5-5.5 5.5h-2c-1.9 0-3.2-.7-4.4-2L4.3 15.6' +
      'c-.6-.7-.5-1.7.2-2.2c.7-.5 1.6-.4 2.2.2L8 15Z" fill="#fff" stroke="#111" ' +
      'stroke-width="1.1" stroke-linejoin="round"/>' +
      '<path d="M11 10v3.2M14 11v2.6M17 12v2" stroke="#111" stroke-width="1" ' +
      'stroke-linecap="round" fill="none"/></svg>';

    const dot = document.createElement('div');
    dot.style.cssText = 'position:absolute;left:0;top:0;will-change:transform';
    const body = document.createElement('div');
    body.style.cssText = 'transition:transform 110ms cubic-bezier(.3,.7,.4,1)';
    dot.appendChild(body);
    layer.appendChild(dot);
    document.documentElement.appendChild(layer);

    if (touch) body.style.cssText = 'opacity:0;transition:opacity 160ms ease-out,transform 160ms ease-out';
    const finger =
      `<div style="width:${SIZE * 1.7}px;height:${SIZE * 1.7}px;margin:-${SIZE * 0.35}px;border-radius:50%;` +
      'background:rgba(255,255,255,.45);box-shadow:0 0 0 1.5px rgba(255,255,255,.9),0 2px 10px rgba(0,0,0,.45)"></div>';
    const CENTRE = { x: 12, y: 12 };

    let pos = { x: -200, y: -200 };
    let shape = '';
    let hot = ARROW_HOT;

    /** Ce qui est sous la pointe, en descendant dans l'iframe du digest. */
    const clickableAt = (x, y) => {
      let el = document.elementFromPoint(x, y);
      if (el?.tagName === 'IFRAME') {
        try {
          const r = el.getBoundingClientRect();
          el = el.contentDocument?.elementFromPoint(x - r.left, y - r.top) ?? el;
        } catch {}
      }
      for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const view = n.ownerDocument.defaultView;
        if (view?.getComputedStyle(n).cursor === 'pointer' || n.tagName === 'A') return true;
      }
      return false;
    };

    const paint = () => {
      const next = touch ? 'finger' : clickableAt(pos.x, pos.y) ? 'hand' : 'arrow';
      if (next !== shape) {
        shape = next;
        body.innerHTML = { finger, hand, arrow }[next];
        hot = { finger: CENTRE, hand: HAND_HOT, arrow: ARROW_HOT }[next];
        body.style.transformOrigin = `${(hot.x / 24) * SIZE}px ${(hot.y / 24) * SIZE}px`;
      }
      const ox = (hot.x / 24) * SIZE;
      const oy = (hot.y / 24) * SIZE;
      dot.style.transform = `translate(${pos.x - ox}px, ${pos.y - oy}px)`;
    };

    window.__recPlace = (x, y) => {
      pos = { x, y };
      paint();
    };

    /** Minimum-jerk : 10t³ − 15t⁴ + 6t⁵. Démarre et freine comme un geste. */
    const mj = (t) => t * t * t * (10 + t * (-15 + 6 * t));

    window.__recGlide = (x, y, duration) =>
      new Promise((resolve) => {
        const from = { ...pos };
        const dx = x - from.x;
        const dy = y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        // Arc léger, toujours du même côté : 6 % de la distance, plafonné.
        const bow = Math.min(40, dist * 0.06);
        const nx = -dy / dist;
        const ny = dx / dist;
        const cx = from.x + dx / 2 + nx * bow;
        const cy = from.y + dy / 2 + ny * bow;
        const t0 = performance.now();
        // `performance.now()` et pas l'horodatage passé par rAF : celui-là suit
        // l'horloge d'animation du document, que la prise ralentit (cf. `RATE`).
        // Le lire ralentissait deux fois — la durée est déjà convertie par
        // `film()` — et un glissé de 0,9 s en prenait 90 réelles.
        const frame = () => {
          const t = Math.min(1, (performance.now() - t0) / duration);
          const k = mj(t);
          const u = 1 - k;
          pos = {
            x: u * u * from.x + 2 * u * k * cx + k * k * x,
            y: u * u * from.y + 2 * u * k * cy + k * k * y,
          };
          paint();
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });

    /** Le bouton s'enfonce : la pointe rétrécit, reste basse, remonte. */
    window.__recPress = () => {
      body.style.transform = 'scale(.84)';
      if (touch) body.style.opacity = '1';
      const ring = document.createElement('div');
      const glow = document.createElement('div');
      const at = `left:${pos.x - 18}px;top:${pos.y - 18}px;width:36px;height:36px;`;
      ring.style.cssText =
        `position:absolute;${at}border-radius:9999px;border:2px solid rgba(${accent},.9);` +
        'transform:scale(.2);opacity:1;' +
        'transition:transform 520ms cubic-bezier(.2,.8,.3,1),opacity 520ms cubic-bezier(.4,0,.6,1)';
      glow.style.cssText =
        `position:absolute;${at}border-radius:9999px;background:rgba(${accent},.28);` +
        'transform:scale(.3);opacity:1;' +
        'transition:transform 380ms cubic-bezier(.2,.8,.3,1),opacity 420ms ease-out';
      layer.insertBefore(glow, dot);
      layer.insertBefore(ring, dot);
      requestAnimationFrame(() => {
        ring.style.transform = 'scale(1.35)';
        ring.style.opacity = '0';
        glow.style.transform = 'scale(.9)';
        glow.style.opacity = '0';
      });
      // Sur `transitionend` et pas sur un délai : la prise ralentit les
      // transitions CSS (cf. `RATE`), un délai en dur couperait l'anneau en vol.
      ring.addEventListener('transitionend', () => { ring.remove(); glow.remove(); }, { once: true });
    };
    window.__recRelease = () => {
      body.style.transform = 'scale(1)';
      if (touch) body.style.opacity = '0';
    };

    // Le survol change pendant un défilement sans que le pointeur bouge : la
    // forme est relue à chaque image, pas seulement pendant un glissé.
    const watch = () => {
      paint();
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);

    /**
     * Scroll at a steady speed, with short ramps at each end.
     *
     * An ease-out curve (`1-(1-t)³`) spends most of its distance in the first
     * third and then crawls — it reads as a flick, not as someone reading. This
     * is a trapezoidal velocity profile instead: accelerate over the first
     * `r`, hold one constant speed, decelerate over the last `r`. The middle,
     * which is most of the shot, moves at a single readable rate.
     */
    const steady = (t, r = 0.22) => {
      const area = 1 - r;
      if (t <= r) return t * t / (2 * r) / area;
      if (t <= 1 - r) return (r / 2 + (t - r)) / area;
      const u = 1 - t;
      return (area - u * u / (2 * r)) / area;
    };

    /** `behavior:'smooth'` is too brisk to film, hence the hand-rolled tween. */
    const tweenScroll = (el, to, duration) =>
      new Promise((resolve) => {
        const from = el.scrollTop;
        const t0 = performance.now();
        // Temps réel, pas l'horodatage rAF : voir `__recGlide`.
        const frame = () => {
          const t = Math.min(1, (performance.now() - t0) / duration);
          el.scrollTop = from + (to - from) * steady(t);
          if (t < 1) requestAnimationFrame(frame);
          else resolve();
        };
        requestAnimationFrame(frame);
      });
    window.__recScroll = tweenScroll;

    /**
     * Scrolls every match that can actually move.
     *
     * `SummaryView` ships two scroll containers — a narrow one and a wide one,
     * one of which is always `display:none`. Taking `querySelector`'s first hit
     * pushed the hidden one, and the summary sat still through the whole shot.
     */
    window.__recScrollAll = (selector, to, duration) => {
      // `getClientRects()` et non `offsetParent !== null` : le second vaut `null`
      // pour tout élément `position: fixed`, ce qui écartait le plateau lui-même
      // — désormais le conteneur défilant du panneau feed. Les deux tests
      // écartent bien `display:none`, seul celui-ci survit au positionnement fixe.
      const targets = Array.from(document.querySelectorAll(selector)).filter(
        (el) => el.getClientRects().length > 0 && el.scrollHeight > el.clientHeight + 4,
      );
      if (!targets.length) throw new Error(`rien de défilable pour ${selector}`);
      return Promise.all(
        targets.map((el) =>
          // `'end'` plutôt qu'une distance en dur : la course utile dépend du
          // nombre de vidéos dans les fixtures, et une valeur figée deviendrait
          // fausse dès qu'on en ajoute une.
          tweenScroll(el, to === 'end' ? el.scrollHeight - el.clientHeight : to, duration),
        ),
      );
    };
  };

  if (document.documentElement) install();
  else document.addEventListener('DOMContentLoaded', install);
};

// ── Pilotage ─────────────────────────────────────────────────────────────────

/**
 * Centre of an element that lives INSIDE an iframe, in viewport coordinates.
 *
 * Computed from the parent document rather than through `frameLocator`. When
 * the stage was CSS-zoomed, rects measured inside the frame came out half-size
 * against the viewport and a click aimed with them landed short — the digest's
 * button was missed that way. The zoom is gone, but reading the frame's own
 * scale factor keeps the maths right whatever scales the frame next.
 */
async function centreInFrame(page, frameSel, innerSel) {
  const at = await page.evaluate(
    ([fs, is]) => {
      const frame = document.querySelector(fs);
      const inner = frame?.contentDocument?.querySelector(is);
      if (!frame || !inner) return null;
      const fr = frame.getBoundingClientRect();
      const ir = inner.getBoundingClientRect();
      // `getBoundingClientRect` rend des px zoomés, `clientWidth` des px CSS :
      // leur rapport EST le facteur d'échelle appliqué au cadre.
      const k = frame.clientWidth ? fr.width / frame.clientWidth : 1;
      return { x: fr.left + (ir.left + ir.width / 2) * k, y: fr.top + (ir.top + ir.height / 2) * k };
    },
    [frameSel, innerSel],
  );
  if (!at) throw new Error(`introuvable dans ${frameSel} : ${innerSel}`);
  return at;
}

/** Centre of an element, in viewport coordinates. `fx`/`fy` bias within it. */
async function centreOf(page, selector, fx = 0.5, fy = 0.5) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error(`introuvable : ${selector}`);
  return { x: box.x + box.width * fx, y: box.y + box.height * fy };
}

/** Set by `capture` while the camera runs: see `quiet` there. */
const camera = { quiet: (fn) => fn() };

/** Where the drawn pointer is, so a glide can size itself by distance. */
let pointer = { x: 0, y: 0 };

/**
 * Move the drawn pointer, and bring the real one along.
 *
 * Without an explicit duration the travel time follows the distance, like a
 * hand does (Fitts): a short hop is quick, crossing the frame takes longer —
 * a fixed 1.1 s made every small correction look like it was wading.
 *
 * The real mouse is nudged at 60 % and on arrival: enough for the tile's hover
 * wash to come up as the pointer reaches it, without a round trip per frame.
 */
async function glide(page, to, duration) {
  step(`glide → ${Math.round(to.x)},${Math.round(to.y)}`);
  const dist = Math.hypot(to.x - pointer.x, to.y - pointer.y);
  const d = duration ?? Math.round(Math.min(1250, 420 + dist * 0.85));
  pointer = to;
  const tween = page.evaluate(([x, y, ms]) => window.__recGlide(x, y, ms), [to.x, to.y, film(d)]);
  await hold(d * 0.6);
  await camera.quiet(() => page.mouse.move(to.x, to.y));
  await tween;
  await camera.quiet(() => page.mouse.move(to.x, to.y));
}

/**
 * A click is a press and a release, 110 ms apart — the time a finger takes.
 * The real button goes down with the drawn one, so the product's own `:active`
 * state is on film too.
 */
async function click(page, at) {
  step('click');
  await page.evaluate(() => window.__recPress());
  await camera.quiet(async () => {
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
  });
  await hold(TOUCH ? 200 : 110);
  await page.evaluate(() => window.__recRelease());
  await camera.quiet(() => page.mouse.up());
}

async function place(page, at) {
  pointer = at;
  await page.evaluate(([x, y]) => window.__recPlace(x, y), [at.x, at.y]);
  await camera.quiet(() => page.mouse.move(at.x, at.y));
}

/** `to` is in the element's own CSS pixels. */
async function scrollSmooth(page, selector, to, duration) {
  step(`scroll ${selector}`);
  await page.evaluate(
    ([sel, top, d]) => window.__recScrollAll(sel, top, d),
    [selector, to, film(duration)],
  );
}

/**
 * Serves YouTube images from Node, fetched once and shared by every take.
 *
 * Left to the browser, the same avatars are requested by four contexts in a
 * row and Google starts refusing some of them. `ChannelAvatar` treats one
 * error as final and swaps in a letter, so takes came out with "M" where a
 * face belongs — and differently each run. Fetching once, with retries, and
 * replaying the bytes makes the shot deterministic.
 */
const imageCache = new Map();
const IMAGE_HOSTS = /https:\/\/(i\.ytimg\.com|yt3\.(ggpht|googleusercontent)\.com)\//;

/**
 * Serves the summaries the real card asks for.
 *
 * Opening a tile now runs the product's own path: `FeedVideoCard` → `useSummarize`
 * → `GET /api/summary/cached`, and on a miss → `POST /api/summarize`, which calls
 * Claude and bills for it. Neither belongs in a recording: the shot has to be
 * identical every run, and a marketing clip should not depend on an API key or
 * on a model's latency.
 *
 * So the cache route is answered from the page's own fixtures — `FixtureBackend`
 * publishes them on `window.__recSummaries`, which keeps one copy of the data
 * instead of a second one living in this script. A served cache means
 * `useSummarize` returns before it ever reaches the streaming branch, so
 * `/api/summarize` is refused outright: if it is ever called, the scenario has
 * drifted and the run should say so rather than quietly spend money.
 */
async function serveSummaries(page) {
  await page.route('**/api/summary/cached*', async (route) => {
    const videoId = new URL(route.request().url()).searchParams.get('videoId');
    const summaries = await page
      .evaluate(() => window.__recSummaries ?? null)
      .catch(() => null);
    const summary = videoId && summaries ? summaries[videoId] : null;

    if (!summary) return route.fulfill({ status: 404, body: '{}' });
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ summary }),
    });
  });

  await page.route('**/api/summarize', async (route) => {
    console.warn(
      '  ⚠ /api/summarize appelé — un résumé manque aux fixtures, le plan sera vide',
    );
    return route.abort();
  });
}

async function serveImages(context) {
  await context.route(IMAGE_HOSTS, async (route) => {
    const url = route.request().url();
    if (!imageCache.has(url)) {
      let body = null;
      for (let i = 0; i < 3 && !body; i++) {
        const res = await fetch(url).catch(() => null);
        if (res?.ok) body = Buffer.from(await res.arrayBuffer());
        else await sleep(300);
      }
      imageCache.set(url, body);
    }
    const body = imageCache.get(url);
    if (body) await route.fulfill({ status: 200, contentType: 'image/jpeg', body });
    else await route.continue();
  });
}

/** Nothing is filmed until every thumbnail has actually painted. */
async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page
    .waitForFunction(
      () => Array.from(document.images).every((i) => i.complete && i.naturalWidth > 0),
      null,
      { timeout: 15_000 },
    )
    .catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await sleep(400);
}

// ── Scénarios ────────────────────────────────────────────────────────────────

/**
 * Both clips loop. Each one therefore ends where it starts, so the seam is a
 * pause and not a jump.
 */

/** Empty part of the sidebar, under the creators; on a phone nothing is shown. */
const feedRest = async () => ({ x: VIEWPORT.width * 0.085, y: VIEWPORT.height * 0.84 });

/**
 * Feed: the days scroll by, then a tile is opened, its summary read, closed.
 */
async function shootFeed(page) {
  const rest = pointer;
  await hold(1100);

  // Down to yesterday and back: the feed is a list of days, not one screen.
  await scrollSmooth(page, '[data-rec="stage"]', TOUCH ? 900 : 480, 2800);
  await hold(900);
  await scrollSmooth(page, '[data-rec="stage"]', 0, 1300);
  await hold(500);

  // The title, not the thumbnail: the thumbnail plays the video.
  const title = await centreOf(page, 'article h3', 0.4, 0.5);
  await glide(page, title);
  await hold(320);
  await click(page, title);

  step('attend la modale');
  await page.waitForSelector('[data-slot="dialog-content"]', { timeout: film(10_000) });
  await hold(1200);

  // Le pointeur s'écarte du texte avant qu'il défile.
  if (!TOUCH) {
    const dialog = await page.locator('[data-slot="dialog-content"]').boundingBox();
    await glide(page, { x: dialog.x + dialog.width - 28, y: dialog.y + dialog.height * 0.55 }, 700);
    await hold(200);
  }

  // Allure de lecture : ~110 px/s.
  await scrollSmooth(page, '[data-slot="dialog-content"] .overflow-y-auto', 340, 3000);
  await hold(900);

  const close = await centreOf(page, '[data-slot="dialog-content"] [data-slot="dialog-close"]:visible');
  await glide(page, close, 650);
  await hold(220);
  await click(page, close);
  step('attend la fermeture');
  await page.waitForSelector('[data-slot="dialog-content"]', { state: 'detached', timeout: film(5_000) });
  await hold(300);

  await glide(page, rest, 900);
  await hold(700);
}

/**
 * Mail: the inbox, the digest opened and read, then its "full summary" button
 * — which
 * leaves the mail client for the public FeedMind page.
 */
/** Repos sous la liste des messages, à l'écart de la barre latérale. */
const mailRest = async () => ({ x: VIEWPORT.width * 0.55, y: VIEWPORT.height * 0.72 });

async function shootMail(page) {
  await hold(1000);

  const row = await centreOf(page, '[data-rec="digest-row"]', 0.3, 0.5);
  await glide(page, row);
  await hold(300);
  await click(page, row);

  await page.waitForSelector('[data-rec="digest-frame"]', { timeout: film(10_000) });
  // Visé par son href, pas par `data-rec` : le marqueur est posé par le pane
  // une fois l'iframe prête, l'ancre est là dès le parse. Deux préfixes
  // distincts dans le template (`#summary-` / `#video-`) — celui-ci n'est porté
  // que par le bouton, pas par la miniature.
  const frame = page.frameLocator('[data-rec="digest-frame"]');
  const cta = frame.locator('a[href^="#summary-"]').first();
  await cta.waitFor({ timeout: film(15_000) });

  // Le pointeur quitte le message pour la marge : on lit le digest, pas la souris.
  await glide(page, { x: VIEWPORT.width * 0.9, y: VIEWPORT.height * 0.6 }, 800);
  await hold(500);

  // Le digest défile dans son iframe, pas dans la page.
  await page.evaluate(async ([top, d]) => {
    const doc = document.querySelector('[data-rec="digest-frame"]')?.contentDocument;
    const el = doc?.scrollingElement;
    if (el) await window.__recScroll(el, top, d);
  }, [170, film(1500)]);
  await hold(600);

  const target = await centreInFrame(page, '[data-rec="digest-frame"]', 'a[href^="#summary-"]');
  await glide(page, target);
  await hold(300);
  await click(page, target);

  await page.waitForSelector('[data-rec="public-summary"]', { timeout: film(10_000) });
  await hold(1000);
  await glide(page, { x: VIEWPORT.width * 0.9, y: VIEWPORT.height * 0.55 }, 800);
  await scrollSmooth(page, '[data-rec="public-summary"]', 300, 2600);
  await hold(1300);
}

// ── Capture ──────────────────────────────────────────────────────────────────

/**
 * Films the take as lossless PNG frames, via CDP.
 *
 * Playwright's `page.screencast()` was used here and had to go: it encodes to
 * VP8 *during* the take, so what ffmpeg received was already a lossy source. On
 * the feed pane that showed — the `backdrop-blur` band at the top came out of
 * the capture marbled into flat patches of colour. A lossless `page.screenshot()`
 * of the same scroll position showed the band perfectly smooth: the browser
 * renders the blur correctly, the capture codec was destroying it. So frames
 * are PNG and nothing is encoded until ffmpeg.
 *
 * CDP's `Page.startScreencast` replaced it next, and delivered PNG — but in CSS
 * pixels, which is what forced the stage zoom (see `SCALE`). The frames now
 * come from `Page.captureScreenshot` in a tight loop, which paints at the device
 * scale. It is slower than a screencast, and the take runs at `RATE` to make up
 * for it.
 *
 * Each frame is stamped on the film's clock — real time since the first frame,
 * times `RATE` — and placed on a fixed `FPS` grid: each tick shows the last
 * frame taken before it. Feeding frames at their *average* rate, as an earlier
 * version did, silently stretched or squeezed whatever was captured unevenly,
 * and the rhythm of the take is the thing being filmed. Repeats are hard links.
 *
 * Returns a stop function resolving to the sequence and the film's origin.
 */
async function capture(context, page, dir) {
  const cdp = await context.newCDPSession(page);
  // Les surcharges d'émulation sont propres à CHAQUE session CDP : celle de
  // Playwright porte le DPR 2, celle-ci non, et ses captures sortaient en 1078 px.
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: VIEWPORT.width,
    height: VIEWPORT.height,
    deviceScaleFactor: SCALE,
    mobile: TOUCH,
  });

  if (process.env.RATE) RATE = Number(process.env.RATE);
  else {
    let n = 0;
    const t = performance.now();
    while (performance.now() - t < 1500) {
      await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
      n++;
    }
    const fps = n / ((performance.now() - t) / 1000);
    RATE = Math.min(1, fps / FILM_FPS_TARGET);
  }
  console.log(`    ralenti ×${RATE.toFixed(3)}`);

  // Toute la timeline du document — animations CSS, transitions, WAAPI (donc
  // framer-motion sur l'opacité) — passe au ralenti de la prise.
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: RATE });

  const writes = [];
  const stamps = [];
  let running = true;
  let hush = null;
  let inflight = Promise.resolve();

  const loop = (async () => {
    let n = 0;
    // Protégée : si le scénario échoue, le contexte se ferme sous la boucle, et
    // son erreur à elle masquerait la vraie.
    while (running) {
      if (hush) await hush;
      const at = performance.now();
      inflight = cdp.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
      });
      const { data } = await inflight;
      // L'horodatage est pris AVANT la requête : c'est l'état de la page à cet
      // instant-là que l'image montre, pas celui de son arrivée.
      stamps.push(at);
      writes.push(writeFile(path.join(dir, `f${String(n++).padStart(6, '0')}.png`), Buffer.from(data, 'base64')));
    }
  })().catch((err) => {
    if (running) throw err;
  });
  // Pas de première image perdue : on ne rend la main qu'une fois la caméra tournante.
  while (!stamps.length) await sleep(5);

  /**
   * Runs `fn` between two frames.
   *
   * Input sent while a capture is being produced is lost: measured, a
   * `mouse.down`/`up` pair on a feed tile never reached its `onClick` while the
   * loop ran, and reached it every time with the loop held. The hold lasts one
   * input round trip — a few milliseconds of real time, a fraction of a frame
   * once slowed down.
   */
  camera.quiet = async (fn) => {
    let release;
    hush = new Promise((r) => (release = r));
    await inflight.catch(() => {});
    try {
      return await fn();
    } finally {
      hush = null;
      release();
    }
  };

  return async () => {
    camera.quiet = (fn) => fn();
    running = false;
    await loop;
    await Promise.all(writes);
    await cdp.detach().catch(() => {});
    if (stamps.length < 2) throw new Error('aucune image capturée');

    // La prise est en pixels d'appareil ou elle ne sert à rien : vérifié sur
    // l'en-tête PNG plutôt que supposé.
    const head = await readFile(path.join(dir, 'f000000.png'));
    const width = head.readUInt32BE(16);
    if (width !== VIEWPORT.width * SCALE) {
      throw new Error(`images en ${width} px de large, ${VIEWPORT.width * SCALE} attendus`);
    }

    const origin = stamps[0];
    const filmAt = (t) => ((t - origin) / 1000) * RATE;
    const seq = path.join(dir, 'seq');
    await mkdir(seq, { recursive: true });
    const ticks = Math.floor(filmAt(stamps[stamps.length - 1]) * FPS) + 1;
    let src = 0;
    const links = [];
    for (let k = 0; k < ticks; k++) {
      while (src + 1 < stamps.length && filmAt(stamps[src + 1]) <= k / FPS) src++;
      links.push(
        link(
          path.join(dir, `f${String(src).padStart(6, '0')}.png`),
          path.join(seq, `s${String(k).padStart(6, '0')}.png`),
        ),
      );
    }
    await Promise.all(links);

    const realFps = (stamps.length - 1) / ((stamps[stamps.length - 1] - origin) / 1000);
    return { pattern: path.join(seq, 's%06d.png'), filmAt, captured: stamps.length, ticks, realFps };
  };
}

// ── Encodage ─────────────────────────────────────────────────────────────────

async function encode(src, stem) {
  const mp4 = path.join(OUT_DIR, `${stem}.mp4`);
  const webm = path.join(OUT_DIR, `${stem}.webm`);
  const poster = path.join(OUT_DIR, `${stem}.webp`);

  /*
   * Les paliers étaient à 26 / 44, justifiés ainsi : « c'est du texte
   * d'interface sur aplats, la compression y est indulgente », et la section
   * étant dans le premier écran, tout visiteur payait le fichier avant de voir
   * quoi que ce soit. Les deux prémisses ont cessé d'être vraies.
   *
   * Le contenu d'abord. Le panneau feed n'est plus une réplique en aplats mais
   * le vrai écran : la navbar y est `backdrop-blur-xl` par-dessus des vignettes
   * qui défilent, et les cartes portent la teinte dominante de leur miniature.
   * Un grand dégradé lisse qui change à chaque image est le pire cas d'un codec
   * par blocs — à 450 kb/s pour du 2156×1120, la bande du haut se marbrait en
   * aplats de couleur. Le réglage n'avait pas bougé, l'image qu'il encodait si.
   *
   * Le placement ensuite. Les deux panneaux étaient des onglets, donc l'un ou
   * l'autre pouvait être la première chose affichée. Ils sont empilés depuis :
   * le clip mail ouvre la section, le clip feed est sous la ligne de flottaison
   * et ne se télécharge qu'à l'approche. Le budget qui contraignait le second
   * n'existe plus sous cette forme.
   */
  await run('ffmpeg', [
    // La séquence est déjà sur une grille fixe (cf. `capture`). Le MP4 est un
    // repli pour vieux appareils : 30 img/s y suffisent.
    '-y', '-framerate', String(FPS), '-i', src.pattern, '-r', '30',
    '-an', '-c:v', 'libx264', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
    '-crf', '23', '-preset', 'slow', '-movflags', '+faststart',
    // 1× et non 2× : le MP4 n'est plus qu'un repli. Safari lit le WebM depuis
    // la 16 sur macOS et iOS 17.4 — ce fichier ne sert qu'aux appareils restés
    // en deçà, souvent anciens, et rien ne justifie de leur envoyer trois fois
    // le poids pour une définition que leur écran n'exploite pas.
    '-vf', `scale=${VIEWPORT.width}:-2`,
    mp4,
  ]);

  await run('ffmpeg', [
    '-y', '-framerate', String(FPS), '-i', src.pattern,
    // `cpu-used 1` : libvpx-vp9 en qualité constante passe le plus clair de son
    // gain de débit dans la recherche de mouvement, et c'est exactement ce qui
    // manque au dégradé animé du haut. L'encodage est plus lent, il tourne
    // quatre fois par tournage et pas en production.
    '-an', '-c:v', 'libvpx-vp9', '-crf', '38', '-b:v', '0', '-row-mt', '1',
    '-deadline', 'good', '-cpu-used', '1', '-pix_fmt', 'yuv420p',
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    webm,
  ]);

  // WebP à la taille d'affichage, pas la frame 2× en JPEG : le poster est peint
  // en fond du cadre, c'est donc LUI l'élément LCP de la section. Mesuré à
  // 199 Ko en JPEG 2156 px pour une image affichée à 1078 au plus ; 48 Ko ici.
  // Passe par `cwebp` : le ffmpeg de Homebrew est compilé sans libwebp.
  const still = path.join(RAW_DIR, `${stem}-poster.png`);
  await run('ffmpeg', [
    '-y', '-i', mp4, '-frames:v', '1', '-vf', `scale=${VIEWPORT.width}:-1`, still,
  ]);
  await run('cwebp', ['-quiet', '-q', '80', still, '-o', poster]);
  await rm(still, { force: true });

  const { stdout } = await run('ffprobe', [
    '-v', 'error', '-show_entries', 'format=duration',
    '-of', 'default=nw=1:nk=1', mp4,
  ]);
  return Number(stdout.trim());
}

// ── Boucle ───────────────────────────────────────────────────────────────────

async function shoot(browser, pane, locale) {
  VIEWPORT = TAKES[pane].viewport;
  TOUCH = TAKES[pane].touch;
  const { route } = TAKES[pane];
  const dir = path.join(RAW_DIR, `${pane}-${locale}`);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });

  const context = await browser.newContext({
    viewport: VIEWPORT,
    hasTouch: TOUCH,
    isMobile: TOUCH,
    deviceScaleFactor: SCALE,
    colorScheme: 'dark',
    locale: locale === 'fr' ? 'fr-FR' : 'en-US',
    // Explicite : la machine qui filme peut avoir « Réduire les animations »
    // activé, et framer-motion supprimerait alors l'ouverture de la modale —
    // sans erreur, juste une prise sans mouvement. Le clip est un asset, il ne
    // doit pas dépendre des réglages système du poste qui l'a produit. Le
    // respect de la préférence se joue côté landing, sur la lecture.
    reducedMotion: 'no-preference',
  });

  // La locale de l'app vient du localStorage (cf. `I18nProvider`), pas de
  // l'en-tête HTTP : on la pose avant que le provider ne lise.
  await context.addInitScript(
    ([l]) => {
      try {
        localStorage.setItem('locale', l);
        localStorage.setItem('feedmind-theme', 'dark');
      } catch {}
    },
    [locale],
  );
  await context.addInitScript(CURSOR_SCRIPT, [ACCENT, TOUCH]);
  await serveImages(context);

  const page = await context.newPage();
  if (process.env.DEBUG) {
    page.on('console', (m) => console.log(`    [page] ${m.type()} ${m.text().slice(0, 160)}`));
    page.on('request', (r) => r.url().includes('/api/') && console.log(`    [req] ${r.method()} ${r.url()}`));
  }
  if (route === 'feed') await serveSummaries(page);
  await page.goto(`${BASE_URL}/landing/record/${route}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.waitForSelector('[data-rec="stage"]', { timeout: 20_000 });

  // Tout le chargement se fait AVANT que la caméra tourne. `recordVideo` sur le
  // contexte filmait depuis la navigation, et il fallait deviner combien couper
  // en tête — une estimation qui dérivait d'une prise à l'autre (10,8 s puis
  // 7,6 s pour la même séquence). `screencast.start()` supprime la question.
  await settle(page);
  // Le pointeur est déjà dans le champ à la première image : il y repose, il
  // n'y apparaît pas — et c'est là que le clip le ramène à la fin.
  await place(page, await (route === 'feed' ? feedRest() : mailRest()));
  await sleep(300);

  const stop = await capture(context, page, dir);
  try {
    await (route === 'feed' ? shootFeed(page) : shootMail(page));
  } catch (err) {
    await page.screenshot({ path: path.join(RAW_DIR, `${pane}-${locale}-echec.png`) }).catch(() => {});
    await stop().catch(() => {});
    throw err;
  }
  const reel = await stop();
  await context.close();
  console.log(
    `    ${reel.captured} images à ${reel.realFps.toFixed(1)}/s réelles` +
      ` → ${(reel.realFps / RATE).toFixed(0)}/s de film → ${reel.ticks} à ${FPS} img/s`,
  );

  const stem = `${pane}-${locale}`;
  const duration = await encode(reel, stem);
  console.log(`  ✔ ${stem} — ${duration.toFixed(1)}s`);
}

async function main() {
  const tools = { ffmpeg: 'ffmpeg', ffprobe: 'ffmpeg', cwebp: 'webp' };
  for (const [bin, formula] of Object.entries(tools)) {
    await run(bin, ['-version']).catch(() => {
      throw new Error(`${bin} est requis — \`brew install ${formula}\``);
    });
  }

  const probe = await fetch(BASE_URL).catch(() => null);
  if (!probe) throw new Error(`aucun serveur sur ${BASE_URL} — lance \`pnpm dev\` d'abord`);

  // `next dev` compile à la demande, et un premier rendu de route peut prendre
  // plus longtemps que les attentes du scénario. Le digest s'est fait sécher
  // comme ça : l'iframe restait sur about:blank pendant que Next compilait, et
  // le bouton n'existait pas encore quand on le cherchait. On paie la compile
  // ici, hors caméra. (Filmer un `next build && next start` l'évite d'office.)
  process.stdout.write('… préchauffage des routes');
  await Promise.all([
    ...['feed', 'mail'].map((p) => fetch(`${BASE_URL}/landing/record/${p}`)),
    ...LOCALES.map((l) => fetch(`${BASE_URL}/landing/digest-preview?locale=${l}`)),
  ]);
  console.log(' ✔\n');

  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(RAW_DIR, { recursive: true });

  const only = process.env.ONLY?.split(',').map((x) => x.trim());

  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );

  try {
    for (const pane of PANES) {
      for (const locale of LOCALES) {
        // `ONLY=feed-fr,mail-en` pour ne refilmer que ceux-là.
        if (only && !only.includes(`${pane}-${locale}`)) continue;
        console.log(`▶ ${pane} · ${locale}`);
        await shoot(browser, pane, locale);
      }
    }
  } finally {
    await browser.close();
    // `KEEP_RAW=1` conserve les PNG de la prise. C'est ce qui a permis d'établir
    // que le marbrage de la bande floue venait de la capture et non de
    // l'encodage final — comparer le brut à la sortie tranche en une minute une
    // question qu'on peut sinon débattre longtemps.
    if (!process.env.KEEP_RAW) await rm(RAW_DIR, { recursive: true, force: true });
  }

}

main().catch((err) => {
  console.error(`\n✖ ${err.message}`);
  process.exit(1);
});
