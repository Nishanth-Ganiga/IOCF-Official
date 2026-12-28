import { useEffect, useState } from 'react';
import { api, type FranchiseBoardView } from '../../data/commandApi';
import MlcTeams from './MlcTeams';
import { HostDirect, IncomingRequests } from './DirectSigning';
import { BoardEarned, HostResults } from './AuctionResults';
import HostRegistered from './HostRegistered';
import { FRANCHISE_LEAGUES, isHostBoard, registrationNotice, registrationProblem, registrationState } from '../../data/commandCenter/franchiseLeagues.mjs';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { Badge, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp } from './Iocf2Ui';

/**
 * "All Franchise League Updates" in a board's profile: Major League Cricket 2027 and Emirates Elite League 2027. Inside each, Registration:
 * the board adds its registered players one by one and sends the list, which goes to the IOCF administrator (Franchise League Details).
 */
export default function FranchiseUpdates({ theme, sub, go }: { theme: BoardTheme; sub?: string; go: (next?: string) => void }) {
  const pal = paletteOf(theme);
  const league = FRANCHISE_LEAGUES.find((l) => l.id === sub);
  if (!league) {
    return (
      <div>
        <div className="mb-5 space-y-4"><IncomingRequests theme={theme} /><BoardEarned theme={theme} /></div>
        <p className="mb-4 text-sm text-mist">Choose a franchise league to register your players for.</p>
        <ul className="grid gap-4 sm:grid-cols-2">
          {FRANCHISE_LEAGUES.map((l) => (
            <li key={l.id}>
              <button type="button" onClick={() => go(l.id)} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5" style={{ ['--hl' as string]: pal.highlight }}>
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>FRANCHISE LEAGUE</span>
                <span className="font-display text-2xl tracking-wide text-bone">{l.name.toUpperCase()}</span>
                <span className="text-sm text-mist">{isHostBoard(l.id, theme.slug) ? 'Hosted by your board: Teams details update, then Registration.' : 'Registration: send your players for this league.'} {registrationState(Date.now()) === 'open' ? '' : `🔒 ${registrationNotice(registrationState(Date.now()))}`}</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  // the host board (USA) of Major League Cricket 2027 does not register players: it has one tile, Teams details update
  if (isHostBoard(league.id, theme.slug)) return <HostLeague theme={theme} league={league.id} leagueName={league.name} back={() => go()} />;
  return (
    <div>
      <button type="button" onClick={() => go()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← ALL FRANCHISE LEAGUE UPDATES</button>
      <h2 className="mt-3 font-display text-3xl tracking-wide text-bone">{league.name.toUpperCase()}</h2>
      <Registration theme={theme} league={league.id} leagueName={league.name} />
    </div>
  );
}

function HostLeague({ theme, league, leagueName, back }: { theme: BoardTheme; league: string; leagueName: string; back: () => void }) {
  const pal = paletteOf(theme);
  const [open, setOpen] = useState<'' | 'teams' | 'reg' | 'direct' | 'results' | 'registered'>('');
  return (
    <div>
      <button type="button" onClick={open ? () => setOpen('') : back} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">← {open ? leagueName.toUpperCase() : 'ALL FRANCHISE LEAGUE UPDATES'}</button>
      <h2 className="mt-3 font-display text-3xl tracking-wide text-bone">{(open === 'teams' ? 'Teams details update' : open === 'reg' ? 'Registration' : open === 'direct' ? 'Direct Signing' : open === 'registered' ? 'Registered players' : open === 'results' ? 'Auction Results' : leagueName).toUpperCase()}</h2>
      {open === 'teams' ? (
        <MlcTeams theme={theme} league={league} leagueName={leagueName} />
      ) : open === 'direct' ? (
        <HostDirect theme={theme} league={league} leagueName={leagueName} />
      ) : open === 'results' ? (
        <HostResults theme={theme} league={league} leagueName={leagueName} />
      ) : open === 'registered' ? (
        <HostRegistered theme={theme} league={league} leagueName={leagueName} />
      ) : open === 'reg' ? (
        <>
          <p className="mt-2 max-w-2xl text-sm text-mist">After the teams are updated, register the {theme.name} players who are left (everyone except the 8 teams&apos; Captains and Marquee Players) for the auction.</p>
          <Registration theme={theme} league={league} leagueName={leagueName} />
        </>
      ) : (
        <>
          <p className="mt-2 max-w-2xl text-sm text-mist">{leagueName} is hosted by the {theme.name} board. First fill in the details of the teams, then register your remaining players for the auction.</p>
          <ul className="mt-5 grid gap-4 sm:grid-cols-2">
            <li>
              <button type="button" onClick={() => setOpen('teams')} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>HOSTING BOARD</span>
                <span className="font-display text-2xl tracking-wide text-bone">TEAMS DETAILS UPDATE</span>
                <span className="text-sm text-mist">The team names and logos, and each team&apos;s Captain and Marquee Player.</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setOpen('reg')} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>AUCTION</span>
                <span className="font-display text-2xl tracking-wide text-bone">REGISTRATION</span>
                <span className="text-sm text-mist">Register the players left after the Captains and Marquee Players for the auction. {registrationState(Date.now()) === 'open' ? '' : `🔒 ${registrationNotice(registrationState(Date.now()))}`}</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setOpen('registered')} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>AUCTION</span>
                <span className="font-display text-2xl tracking-wide text-bone">REGISTERED PLAYERS</span>
                <span className="text-sm text-mist">Which boards have sent their list, and every player registered for {leagueName}.</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setOpen('direct')} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>TEAMS</span>
                <span className="font-display text-2xl tracking-wide text-bone">DIRECT SIGNING</span>
                <span className="text-sm text-mist">Each team signs one player from any other board: choose the team, the board and the player, and that board accepts or rejects.</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
            <li>
              <button type="button" onClick={() => setOpen('results')} className="group flex h-full w-full flex-col items-start gap-2 rounded-2xl border border-white/10 bg-black/50 p-6 text-left backdrop-blur-sm transition hover:-translate-y-0.5">
                <span className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>AUCTION</span>
                <span className="font-display text-2xl tracking-wide text-bone">AUCTION RESULTS</span>
                <span className="text-sm text-mist">Enter who each team bought and for how many credits. The IOCF administrator approves every sale, and the credits go to the player&apos;s board (IOCF 2.0).</span>
                <span className="mt-2 text-xs font-semibold tracking-[0.2em] transition group-hover:translate-x-1" style={{ color: pal.highlight }}>OPEN →</span>
              </button>
            </li>
          </ul>
        </>
      )}
    </div>
  );
}

function Registration({ theme, league, leagueName }: { theme: BoardTheme; league: string; leagueName: string }) {
  const pal = paletteOf(theme);
  const [view, setView] = useState<FranchiseBoardView | null>(null);
  const [error, setError] = useState('');
  const [keys, setKeys] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setView(null);
    api.franchiseBoard(theme.slug, league).then((v) => { setView(v); setKeys(v.registration?.players.map((p) => p.key) ?? []); }, (e) => setError(errText(e)));
  }, [theme.slug, league]);

  if (error) return <div className="mt-4"><Note tone="error">{error}</Note></div>;
  if (!view) return <p className="mt-4 text-sm text-smoke" aria-busy="true">Loading…</p>;

  const sent = view.registration?.status === 'submitted';
  const off = !view.canEdit; // outside the registration dates: the fields are disabled for a board (the administrator is never blocked)
  const names = new Map(view.roster.map((p) => [p.key, p.name]));
  const taken = new Map(view.unavailable.map((u) => [u.key, u.league]));
  const away = view.roster.filter((p) => taken.has(p.key) && !keys.includes(p.key));
  const left = view.roster.filter((p) => !keys.includes(p.key) && !taken.has(p.key)).sort((a, b) => a.name.localeCompare(b.name));
  const problem = registrationProblem(keys, view.roster, { submitting: true });

  const run = async (action: () => Promise<FranchiseBoardView>, done: string) => {
    setBusy(true);
    setFlash(null);
    try {
      const v = await action();
      setView(v);
      setKeys(v.registration?.players.map((p) => p.key) ?? []);
      setFlash({ ok: true, text: done });
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setConfirm(false);
    setBusy(false);
  };

  return (
    <div className="mt-5 space-y-4">
      <Panel title="REGISTRATION" accent={pal.highlight} right={<Badge status={sent ? 'submitted' : 'draft'} label={sent ? 'Sent to the IOCF administrator' : 'Not sent yet'} />}>
        <p className="text-sm text-mist">
          Add the players of {theme.name} you are registering for <b className="text-bone">{leagueName}</b>, one by one from your registered players, then press <b className="text-bone">Send the list</b>. It goes to the IOCF administrator.
        </p>
        <div className="mt-3"><Note tone={off || view.window.state !== 'open' ? 'warn' : 'info'}>{off ? `🔒 ${view.window.notice} Registration is disabled for boards until then.` : view.window.state !== 'open' ? `${view.window.notice} It is not open for boards, but as the IOCF administrator you can still add and send a list.` : view.window.notice}</Note></div>
        {sent && (
          <p className="mt-3 text-sm text-bone">
            Sent {stamp(view.registration?.submittedAt)} by {view.registration?.submittedBy}. The list is now locked; if it must change, ask the IOCF administrator to reopen it.
          </p>
        )}
        {!sent && view.registration?.reopenedAt && <p className="mt-3 text-xs text-smoke">Reopened by the IOCF administrator {stamp(view.registration.reopenedAt)}: change the list and send it again.</p>}

        <p className="mt-4 text-sm" style={{ color: keys.length ? '#6fcf8e' : '#e9b44c' }}>{keys.length} player{keys.length === 1 ? '' : 's'} in the list</p>
        {keys.length > 0 && (
          <ol className="mt-3 grid gap-2 sm:grid-cols-2">
            {keys.map((k, i) => (
              <li key={k} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-sm text-bone">
                <span><span className="mr-2 text-smoke">{i + 1}.</span>{names.get(k) ?? k}</span>
                {!sent && !off && <button type="button" onClick={() => setKeys(keys.filter((x) => x !== k))} aria-label={`Remove ${names.get(k) ?? k}`} className="text-xs font-semibold text-mist hover:text-crimson-2">✕</button>}
              </li>
            ))}
          </ol>
        )}
        {!sent && !off && (
          <label className="mt-4 block max-w-md">
            <span className="text-[11px] font-semibold tracking-[0.16em] text-smoke">ADD A PLAYER</span>
            <select value="" disabled={off || !left.length} onChange={(e) => e.target.value && setKeys([...keys, e.target.value])} aria-label="Add a player to the list" className={field}>
              <option value="">{off ? 'Registration is not open' : left.length ? 'Choose a player…' : view.roster.length ? 'Every registered player is in the list' : 'Your board has no registered players'}</option>
              {left.map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
            </select>
          </label>
        )}
        {!sent && !off && away.length > 0 && <p className="mt-2 text-xs text-smoke">{away.length} player{away.length === 1 ? ' is' : 's are'} already placed and cannot be added here (a player can be registered for one franchise league only; a team Captain or Marquee Player is already in the league): {away.map((p) => `${p.name} (${taken.get(p.key)})`).join(', ')}.</p>}
        {!sent && !off && (
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button type="button" disabled={off || busy || Boolean(problem)} onClick={() => setConfirm(true)} className={btn} style={btnGold}>SEND THE LIST</button>
            <button type="button" disabled={off || busy} onClick={() => void run(() => api.franchiseSave(theme.slug, league, keys), 'Draft saved. It has not been sent yet.')} className={btnGhost}>SAVE DRAFT</button>
          </div>
        )}
        {!sent && !off && problem && <p className="mt-2 text-xs text-[#e9b44c]">{problem}</p>}
        {confirm && (
          <div role="alertdialog" aria-label="Send the list" className="mt-3 rounded-xl border border-white/20 bg-black/50 px-4 py-3">
            <p className="text-sm text-bone">Send {keys.length} player{keys.length === 1 ? '' : 's'} for {leagueName} to the IOCF administrator? The list is locked once sent.</p>
            <div className="mt-3 flex gap-3">
              <button type="button" disabled={busy} onClick={() => void run(() => api.franchiseSubmit(theme.slug, league, keys), 'The list was sent to the IOCF administrator.')} className={btn} style={btnGold}>{busy ? 'SENDING…' : 'YES, SEND'}</button>
              <button type="button" onClick={() => setConfirm(false)} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">CANCEL</button>
            </div>
          </div>
        )}
        {flash && <div className="mt-3"><Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note></div>}
      </Panel>
    </div>
  );
}
