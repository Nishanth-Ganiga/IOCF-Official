import { useCallback, useEffect, useState } from 'react';
import { api, type CharterData, type CharterMeta } from '../../data/commandApi';
import { GOLD, Note, Panel, btn, btnGhost, btnGold, errText, field, stamp } from './Iocf2Ui';

type Nav = (...parts: string[]) => void;
type Line = { label: string; credits: string };
type Form = Omit<CharterData, 'teams' | 'qualifierPlaces' | 'prizes' | 'awards'> & { teams: string; qualifierPlaces: string; prizes: Line[]; awards: Line[] };

const toForm = (d: CharterData): Form => ({
  ...d,
  teams: d.teams === null ? '' : String(d.teams),
  qualifierPlaces: d.qualifierPlaces === null ? '' : String(d.qualifierPlaces),
  prizes: d.prizes.map((p) => ({ label: p.label, credits: String(p.credits) })),
  awards: d.awards.map((p) => ({ label: p.label, credits: String(p.credits) })),
});
const lines = (l: Line[]) => l.map((x) => ({ label: x.label, credits: x.credits === '' ? '' : Number(x.credits) }));

const label = 'mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke';

function Field({ name, children, hint }: { name: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className={label}>{name.toUpperCase()}</span>
      {children}
      {hint && <span className="mt-1 block text-[12px] text-smoke">{hint}</span>}
    </label>
  );
}

function Lines({ title, rows, set, empty }: { title: string; rows: Line[]; set: (r: Line[]) => void; empty: string }) {
  const change = (i: number, patch: Partial<Line>) => set(rows.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  return (
    <div>
      <p className={label}>{title.toUpperCase()}</p>
      {!rows.length && <p className="mb-2 text-sm text-smoke">{empty}</p>}
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[1fr_9rem_auto] items-center gap-2">
            <input className={field} value={r.label} maxLength={80} placeholder="Name" aria-label={`${title} name ${i + 1}`} onChange={(e) => change(i, { label: e.target.value })} />
            <input className={field} value={r.credits} inputMode="numeric" placeholder="Credits" aria-label={`${title} credits ${i + 1}`} onChange={(e) => change(i, { credits: e.target.value.replace(/[^0-9]/g, '') })} />
            <button type="button" className={btnGhost} aria-label={`Remove ${title} line ${i + 1}`} onClick={() => set(rows.filter((_, k) => k !== i))}>
              REMOVE
            </button>
          </li>
        ))}
      </ul>
      {rows.length < 30 && (
        <button type="button" className={`${btnGhost} mt-2`} onClick={() => set([...rows, { label: '', credits: '' }])}>
          + ADD A LINE
        </button>
      )}
    </div>
  );
}

function Editor({ id, nav }: { id: string; nav: Nav }) {
  const [meta, setMeta] = useState<CharterMeta | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<{ at: number | null; by: string | null }>({ at: null, by: null });
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api.adminCharter(id);
      setMeta(r.charter);
      setForm(toForm(r.data));
      setSaved({ at: r.updatedAt, by: r.updatedBy });
      setError('');
    } catch (e) {
      setError(errText(e));
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const save = async () => {
    if (!form) return;
    setBusy(true);
    setFlash(null);
    try {
      const r = await api.saveCharter(id, { ...form, teams: form.teams === '' ? null : Number(form.teams), qualifierPlaces: form.qualifierPlaces === '' ? null : Number(form.qualifierPlaces), prizes: lines(form.prizes), awards: lines(form.awards) });
      setForm(toForm(r.data));
      setSaved({ at: r.updatedAt, by: 'you' });
      setFlash({ ok: true, text: r.data.published ? 'Saved. It is now shown on the website.' : 'Saved as a draft. It is not shown on the website yet.' });
    } catch (e) {
      setFlash({ ok: false, text: errText(e) });
    }
    setBusy(false);
  };

  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav('charters')} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO CHARTERS
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">{(meta?.name ?? 'CHARTER').toUpperCase()}</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">
          {meta?.when ? `Planned for ${meta.when}. ` : ''}Fill in what you know and save. Nothing shows on the website until you tick <b className="text-bone">Show on the website</b>. You can come back and change it at any time.
        </p>
      </header>

      <div className="mt-6 space-y-4">
        {error && <Note tone="error">{error}</Note>}
        {flash && <Note tone={flash.ok ? 'ok' : 'error'}>{flash.text}</Note>}
      </div>

      {form && meta && (
        <div className="mt-6 space-y-6">
          <Panel title="WHERE AND WHEN">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field name="Host board"><input className={field} value={form.host} maxLength={80} onChange={(e) => set('host', e.target.value)} /></Field>
              <Field name="Format" hint="For example T20, ODI or 100 balls."><input className={field} value={form.format} maxLength={40} onChange={(e) => set('format', e.target.value)} /></Field>
              <Field name="Start date"><input type="date" className={field} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></Field>
              <Field name="End date"><input type="date" className={field} value={form.endDate} onChange={(e) => set('endDate', e.target.value)} /></Field>
              <Field name="Entry deadline" hint="The last council review you approved before this date decides who qualifies directly. Approve the review in time."><input type="date" className={field} value={form.entryDeadline} onChange={(e) => set('entryDeadline', e.target.value)} /></Field>
              <Field name="Number of teams"><input className={field} inputMode="numeric" value={form.teams} onChange={(e) => set('teams', e.target.value.replace(/[^0-9]/g, ''))} /></Field>
              <div className="sm:col-span-2"><Field name="Venues"><textarea className={field} rows={2} value={form.venues} maxLength={400} onChange={(e) => set('venues', e.target.value)} /></Field></div>
              <div className="sm:col-span-2"><Field name="Groups and format of play"><textarea className={field} rows={2} value={form.groups} maxLength={400} onChange={(e) => set('groups', e.target.value)} /></Field></div>
            </div>
          </Panel>

          <Panel title="WHO QUALIFIES">
            <ul className="mb-4 space-y-1 text-sm leading-relaxed text-mist">
              <li>• The <b className="text-bone">{meta.directPlaces} boards of the Council of Champions qualify directly</b> (the council as set by the last review you approved before the entry deadline).</li>
              <li>• Champions boards are <b className="text-bone">seeded apart</b> in the group draw.</li>
            </ul>
            <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
              <Field name="Qualifier places"><input className={field} inputMode="numeric" value={form.qualifierPlaces} onChange={(e) => set('qualifierPlaces', e.target.value.replace(/[^0-9]/g, ''))} /></Field>
              <Field name="How the other boards qualify"><textarea className={field} rows={3} value={form.qualification} maxLength={1500} onChange={(e) => set('qualification', e.target.value)} /></Field>
            </div>
          </Panel>

          <Panel title="PRIZES AND AWARDS (CREDITS)">
            <div className="space-y-6">
              <Lines title="Prizes" rows={form.prizes} set={(r) => set('prizes', r)} empty="No prizes yet." />
              <Lines title="Awards" rows={form.awards} set={(r) => set('awards', r)} empty="No awards yet." />
            </div>
          </Panel>

          <Panel title="RULES AND NOTES">
            <div className="grid gap-4">
              <Field name="Rules"><textarea className={field} rows={6} value={form.rules} maxLength={4000} onChange={(e) => set('rules', e.target.value)} /></Field>
              <Field name="Notes"><textarea className={field} rows={3} value={form.notes} maxLength={2000} onChange={(e) => set('notes', e.target.value)} /></Field>
            </div>
          </Panel>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/10 bg-ink-2 p-5">
            <label className="flex items-center gap-3 text-sm text-bone">
              <input type="checkbox" checked={form.published} onChange={(e) => set('published', e.target.checked)} className="h-4 w-4 accent-[#c9a24b]" />
              Show on the website
            </label>
            <div className="flex items-center gap-4">
              {saved.at && <span className="text-xs text-smoke">Last saved {stamp(saved.at)}{saved.by ? ` by ${saved.by}` : ''}</span>}
              <button type="button" disabled={busy} onClick={() => void save()} className={btn} style={btnGold}>
                {busy ? 'SAVING…' : 'SAVE'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Administrator: tournament charters. Today: the Champions Trophy 2027 (September 2027). */
export default function AdminCharters({ nav, id }: { nav: Nav; id?: string }) {
  const [list, setList] = useState<Awaited<ReturnType<typeof api.adminCharters>>['charters'] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (id) return;
    api.adminCharters().then((r) => setList(r.charters)).catch((e) => setError(errText(e)));
  }, [id]);
  if (id) return <Editor id={id} nav={nav} />;
  return (
    <div className="gutter pb-20 pt-28">
      <button type="button" onClick={() => nav()} className="text-xs font-semibold tracking-[0.2em] text-mist transition hover:text-bone">
        ← BACK TO ADMIN DASHBOARD
      </button>
      <header className="mt-6">
        <p className="text-[11px] font-semibold tracking-[0.3em]" style={{ color: GOLD }}>MASTER ADMINISTRATOR</p>
        <h1 className="mt-1 font-display text-[clamp(2.2rem,6vw,4.5rem)] leading-[0.9] tracking-wide text-bone">TOURNAMENT CHARTERS</h1>
        <p className="mt-3 max-w-3xl text-sm leading-relaxed text-mist">The details of a tournament that has not been played yet: where and when, who qualifies, prizes, awards and rules. Each one stays hidden from the website until you publish it.</p>
      </header>
      {error && <div className="mt-6"><Note tone="error">{error}</Note></div>}
      <ul className="mt-6 grid gap-4 lg:grid-cols-2">
        {(list ?? []).map((c) => (
          <li key={c.id}>
            <button type="button" onClick={() => nav('charters', c.id)} className="block h-full w-full rounded-2xl border border-[#c9a24b]/60 bg-ink-2 p-5 text-left transition hover:-translate-y-0.5 hover:border-[#c9a24b]">
              <span className="flex items-start justify-between gap-3">
                <span className="font-display text-2xl tracking-wide text-bone">{c.name.toUpperCase()}</span>
                <span className="rounded-full border border-[#c9a24b] px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.18em] text-[#c9a24b]">{c.published ? 'PUBLISHED' : c.filled ? 'DRAFT' : 'EMPTY'}</span>
              </span>
              <span className="mt-1 block text-sm text-mist">{c.when} · {c.directPlaces} boards qualify directly</span>
              {c.updatedAt && <span className="mt-2 block text-xs text-smoke">Last saved {stamp(c.updatedAt)}</span>}
              <span className="mt-4 block text-xs font-semibold tracking-[0.2em] text-[#c9a24b]">OPEN →</span>
            </button>
          </li>
        ))}
      </ul>
      {!list && !error && <p className="mt-6 text-sm text-smoke" aria-busy="true">Loading…</p>}
    </div>
  );
}
