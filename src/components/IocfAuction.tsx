import { useEffect } from 'react';
import type { ProfileId } from '../data/portfolio';
import { useSmoothScroll } from '../hooks/smoothScroll';
import { IocfHeader } from './IocfHome';
import SiteFooter from './SiteFooter';

const GOLD = '#c9a24b';

/** The Auction profile. Nothing is added here yet: the content will be built when the details are ready. */
export default function IocfAuction({ profileId, onSwitch }: { profileId: ProfileId; onSwitch: (id: ProfileId) => void }) {
  const { scrollTo } = useSmoothScroll();
  useEffect(() => {
    scrollTo(0, { offset: 0 });
  }, [scrollTo]);
  const links = [{ id: 'top', label: 'Auction' }];
  return (
    <>
      <IocfHeader profileId={profileId} onSwitch={onSwitch} go={() => scrollTo(0, { offset: 0 })} links={links} searchable={links} />
      <main className="min-h-[100svh]">
        <section id="top" className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(55%_60%_at_78%_45%,rgba(122,86,20,0.45),transparent_70%)]" />
          <div className="gutter relative z-[2] pb-8 pt-28">
            <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>
              INTERNATIONAL ONLINE CRICKET FEDERATION
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.6rem,8vw,6rem)] leading-[0.9] tracking-wide text-bone">AUCTION</h1>
          </div>
        </section>
        <SiteFooter />
      </main>
    </>
  );
}
