'use client';

import { MAIN_ID } from '@/components/frame/SkipLink';
import LandingHeader from './sections/LandingHeader';
import Hero from './sections/Hero';
import MorningMail from './sections/MorningMail';
import FeedShow from './sections/FeedShow';
import FooterCta from './sections/FooterCta';

// Dark whatever the stored preference: the product lives in dark (DESIGN.md),
// and the white sheets of the page, mail and summaries, read against it.
export default function LandingPage() {
  return (
    <div className="dark relative min-h-screen overflow-x-clip bg-background text-foreground">
      <LandingHeader />
      <main id={MAIN_ID}>
        <Hero />
        <MorningMail />
        <FeedShow />
      </main>
      <FooterCta />
    </div>
  );
}
