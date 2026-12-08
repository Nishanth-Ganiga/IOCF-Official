import { useEffect, useState } from 'react';
import { COMMAND_CENTER_ENABLED } from '../data/features';
import type { ProfileId } from '../data/portfolio';
import { useSmoothScroll } from '../hooks/smoothScroll';
import { IocfHeader } from './IocfHome';
import { BackButton } from './IocfPlayers';
import AuctionEel from './AuctionEel';
import AuctionMlc from './AuctionMlc';
import SiteFooter from './SiteFooter';

const GOLD = '#c9a24b';
const ROUTE = '#/auction';

/** The two auctions. Their content is added later; each opens its own (still empty) page. */
const AUCTIONS = [
  { id: 'major-league-cricket-2027', title: 'Major League Cricket 2027', blurb: 'Hosted by the USA Board: 8 franchises, pre-auction signings, the auction, squads and purses.' },
  { id: 'emirates-elite-league-2027', title: 'Emirates Elite League 2027', blurb: 'Hosted by the UAE Board: the teams, their Captains and Marquee Players.' },
];

const readRoute = () => {
  const h = window.location.hash;
  if (!h.startsWith(ROUTE)) return null;
  const id = h.slice(ROUTE.length).split('/').filter(Boolean)[0];
  return AUCTIONS.find((a) => a.id === id) ?? null;
};
const navigate = (id?: string) => {
  window.location.hash = id ? `${ROUTE}/${id}` : ROUTE;
};

const tile = 'group flex h-full w-full flex-col items-start gap-3 rounded-2xl border border-white/10 bg-ink-2 p-6 text-left transition duration-300 hover:-translate-y-0.5 hover:border-[#c9a24b]/60';

/** The Auction profile: Major League Cricket 2027, Emirates Elite League 2027 and the IOCF Admin login. */
export default function IocfAuction({ profileId, onSwitch }: { profileId: ProfileId; onSwitch: (id: ProfileId) => void }) {
  const { scrollTo } = useSmoothScroll();
  const [route, setRoute] = useState(readRoute);
  const [note, setNote] = useState('');
  useEffect(() => {
    const on = () => setRoute(readRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    scrollTo(0, { offset: 0 });
  }, [route, scrollTo]);
  const links = [{ id: 'top', label: 'Auction' }];
  const adminLogin = () => {
    // staff sign in through the Command Center; a public build has no sign-in form at all (see data/features.ts)
    if (COMMAND_CENTER_ENABLED) onSwitch('command-center');
    else setNote('IOCF Admin sign-in is not available on this website. Staff sign in at the IOCF admin website.');
  };

  return (
    <>
      <IocfHeader profileId={profileId} onSwitch={onSwitch} go={() => (route ? navigate() : scrollTo(0, { offset: 0 }))} links={links} searchable={links} />
      <main className="min-h-[100svh]">
        <section id="top" className="relative overflow-hidden">
          <div aria-hidden className="absolute inset-0 bg-[radial-gradient(55%_60%_at_78%_45%,rgba(122,86,20,0.45),transparent_70%)]" />
          <div className="gutter relative z-[2] pb-8 pt-28">
            {route && <BackButton onClick={() => navigate()}>BACK TO AUCTION</BackButton>}
            <p className="mt-3 text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>
              INTERNATIONAL ONLINE CRICKET FEDERATION
            </p>
            <h1 className="mt-3 font-display text-[clamp(2.6rem,8vw,6rem)] leading-[0.9] tracking-wide text-bone">{(route?.title ?? 'Auction').toUpperCase()}</h1>
          </div>
        </section>

        {route ? (
          route.id === 'major-league-cricket-2027' ? (
            <AuctionMlc />
          ) : route.id === 'emirates-elite-league-2027' ? (
            <AuctionEel />
          ) : (
            <section aria-label={route.title} className="gutter pb-20">
              <p className="rounded-2xl border border-white/10 bg-ink-2 p-6 text-sm text-mist">Nothing has been added here yet.</p>
            </section>
          )
        ) : (
          <section aria-label="Auction" className="gutter pb-20">
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {AUCTIONS.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => navigate(a.id)} className={tile}>
                    <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>AUCTION</span>
                    <span className="font-display text-2xl tracking-wide text-bone">{a.title.toUpperCase()}</span>
                    <span className="text-sm leading-relaxed text-mist">{a.blurb}</span>
                    <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>OPEN →</span>
                  </button>
                </li>
              ))}
              <li>
                <button type="button" onClick={adminLogin} className={tile}>
                  <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: GOLD }}>ADMINISTRATORS</span>
                  <span className="font-display text-2xl tracking-wide text-bone">IOCF ADMIN LOGIN</span>
                  <span className="text-sm leading-relaxed text-mist">Sign in as an IOCF administrator.</span>
                  <span className="mt-auto text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: GOLD }}>SIGN IN →</span>
                </button>
              </li>
            </ul>
            {note && <p role="status" className="mt-4 rounded-xl border border-[#c9a24b]/50 bg-[#c9a24b]/10 px-4 py-3 text-sm text-bone">{note}</p>}
          </section>
        )}
        <SiteFooter />
      </main>
    </>
  );
}
