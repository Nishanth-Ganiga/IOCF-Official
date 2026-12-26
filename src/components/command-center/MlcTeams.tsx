import { useEffect, useRef, useState } from 'react';
import { api, type MlcTeam, type MlcTeamsView } from '../../data/commandApi';
import { MAX_LOGO_CHARS } from '../../data/commandCenter/franchiseLeagues.mjs';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { Badge, Confirm, Note, Panel, btn, btnGhost, btnGold, errText, field } from './Iocf2Ui';

/** A picked image shrunk to at most 256 px (PNG, or WebP if that is smaller than the limit) so it is small enough to store. */
async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => bad(new Error('That file is not an image.'));
      i.src = url;
    });
    const scale = Math.min(1, 256 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL('image/png');
    if (out.length > MAX_LOGO_CHARS) out = canvas.toDataURL('image/webp', 0.85);
    if (out.length > MAX_LOGO_CHARS) throw new Error('The logo is too large: choose a simpler image.');
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Teams details update (the hosting USA Board, Major League Cricket 2027): the 8 teams. Each has a name, a logo, and the USA Board's
 * Captain and Marquee Player. A player can be in one team only. The server checks everything again.
 */
export default function MlcTeams({ theme, league, leagueName }: { theme: BoardTheme; league: string; leagueName: string }) {
  const [view, setView] = useState<MlcTeamsView | null>(null);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    api.leagueTeams(theme.slug, league).then(setView, (e) => setError(errText(e)));
  }, [theme.slug, league]);
  if (error) return <div className="mt-4"><Note tone="error">{error}</Note></div>;
  if (!view) return <p className="mt-4 text-sm text-smoke" aria-busy="true">Loading…</p>;
  const done = view.teams.filter((t) => t.name && t.logo && t.captain && t.marquee).length;
  return (
    <div className="mt-5 space-y-4">
      <Note>
        {leagueName} has {view.slots} teams. For each team add the <b>name</b>, upload the <b>logo</b> and choose the team&apos;s <b>Captain</b> and <b>Marquee Player</b> from the {theme.name} board&apos;s registered players. A player can be in one team only.
        <span className="ml-2 font-semibold">{done} of {view.slots} teams complete.</span>
      </Note>
      {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      <ul className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: view.slots }, (_, i) => i + 1).map((n) => (
          <li key={n}>
            <TeamCard slug={theme.slug} league={league} n={n} view={view} team={view.teams.find((t) => t.slot === n) ?? null} accent={paletteOf(theme).highlight} onView={setView} onFlash={setFlash} />
          </li>
        ))}
      </ul>
    </div>
  );
}

function TeamCard({ slug, league, n, view, team, accent, onView, onFlash }: { slug: string; league: string; n: number; view: MlcTeamsView; team: MlcTeam | null; accent: string; onView: (v: MlcTeamsView) => void; onFlash: (f: { ok: boolean; text: string } | null) => void }) {
  const [name, setName] = useState(team?.name ?? '');
  const [logo, setLogo] = useState<string | null | undefined>(undefined); // undefined = keep the saved one
  const [captain, setCaptain] = useState(team?.captain ?? '');
  const [marquee, setMarquee] = useState(team?.marquee ?? '');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  // the saved values change when the server answers
  useEffect(() => {
    setName(team?.name ?? '');
    setCaptain(team?.captain ?? '');
    setMarquee(team?.marquee ?? '');
    setLogo(undefined);
  }, [team?.name, team?.captain, team?.marquee, team?.logo]);

  const shownLogo = logo === undefined ? (team?.logo ?? null) : logo;
  // players already used by the other teams are not offered
  const used = new Map(view.teams.filter((t) => t.slot !== n).flatMap((t) => [t.captain, t.marquee].filter(Boolean).map((k) => [k as string, t.name] as const)));
  const free = view.roster.filter((p) => !used.has(p.key)).sort((a, b) => a.name.localeCompare(b.name));
  const lockCap = Boolean(view.frozen && team?.captain);
  const lockMar = Boolean(view.frozen && team?.marquee);
  const complete = Boolean(team?.name && team.logo && team.captain && team.marquee);
  const dirty = (team?.name ?? '') !== name || (team?.captain ?? '') !== captain || (team?.marquee ?? '') !== marquee || logo !== undefined;

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      setLogo(await shrink(f));
      onFlash(null);
    } catch (e) {
      onFlash({ ok: false, text: e instanceof Error ? e.message : 'The logo could not be read.' });
    }
    if (file.current) file.current.value = '';
  };
  const save = async () => {
    setBusy(true);
    onFlash(null);
    try {
      onView(await api.leagueTeamSave(slug, league, n, { name, captain: captain || null, marquee: marquee || null, ...(logo !== undefined ? { logo } : {}) }));
      onFlash({ ok: true, text: `Team ${n} saved.` });
    } catch (e) {
      onFlash({ ok: false, text: errText(e) });
    }
    setBusy(false);
  };
  const remove = async () => {
    setBusy(true);
    try {
      onView(await api.leagueTeamRemove(slug, league, n));
      onFlash({ ok: true, text: `Team ${n} was cleared.` });
    } catch (e) {
      onFlash({ ok: false, text: errText(e) });
    }
    setRemoving(false);
    setBusy(false);
  };

  return (
    <Panel title={`TEAM ${n}`} accent={accent} right={<Badge status={complete ? 'approved' : team ? 'submitted' : 'draft'} label={complete ? 'Complete' : team ? 'Incomplete' : 'Empty'} />}>
      <div className="flex items-start gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-ink">
          {shownLogo ? <img src={shownLogo} alt={`${name || `Team ${n}`} logo`} className="h-full w-full object-contain" /> : <span className="px-1 text-center text-[10px] text-smoke">NO LOGO</span>}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">TEAM NAME<input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className={field} /></label>
          <div className="flex flex-wrap gap-2">
            <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" aria-label={`Logo for team ${n}`} className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <button type="button" onClick={() => file.current?.click()} className={btnGhost}>{shownLogo ? 'CHANGE LOGO' : 'UPLOAD LOGO'}</button>
            {shownLogo && <button type="button" onClick={() => setLogo(null)} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-bone">REMOVE LOGO</button>}
          </div>
        </div>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">CAPTAIN
          <select value={captain} disabled={lockCap} onChange={(e) => setCaptain(e.target.value)} className={field}>
            <option value="">Choose the Captain…</option>
            {free.filter((p) => p.key !== marquee).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
        <label className="block text-[11px] font-semibold tracking-[0.16em] text-smoke">MARQUEE PLAYER
          <select value={marquee} disabled={lockMar} onChange={(e) => setMarquee(e.target.value)} className={field}>
            <option value="">Choose the Marquee Player…</option>
            {free.filter((p) => p.key !== captain).map((p) => <option key={p.key} value={p.key}>{p.name}</option>)}
          </select>
        </label>
      </div>
      {(lockCap || lockMar) && view.freezeNotice && <p className="mt-2 text-xs text-smoke">{view.freezeNotice}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" disabled={busy || !dirty || name.trim().length < 3} onClick={() => void save()} className={btn} style={btnGold}>{busy ? 'SAVING…' : 'SAVE TEAM'}</button>
        {team && !(lockCap || lockMar) && <button type="button" onClick={() => setRemoving(true)} className="text-xs font-semibold tracking-[0.16em] text-mist hover:text-[#d9534f]">CLEAR TEAM</button>}
      </div>
      {removing && <Confirm danger text={`Clear Team ${n} (${team?.name})? Its name, logo, Captain and Marquee Player are removed.`} yes="CLEAR" busy={busy} onYes={() => void remove()} onNo={() => setRemoving(false)} />}
    </Panel>
  );
}

