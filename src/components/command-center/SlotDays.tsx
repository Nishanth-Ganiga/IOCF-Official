import { useState } from 'react';
import type { AvailDay } from '../../data/commandApi';
import { Note, btn, btnGold, errText, field as _f } from './Iocf2Ui';

void _f;
const dayText = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
const label = (s: string) => { const [h, m] = s.split(':').map(Number); return `${h > 12 ? h - 12 : h}:${String(m).padStart(2, '0')} PM`; };

/** One day with the six time slots (IST) to switch on and off: at least `min` must be on. */
function Day({ d, slots, min, save, allowNone }: { d: AvailDay; slots: string[]; min: number; save: (date: string, slots: string[]) => Promise<void>; allowNone: boolean }) {
  const [on, setOn] = useState<string[]>(d.slots);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const closed = d.open === false;
  const toggle = (s: string) => setOn((l) => (l.includes(s) ? l.filter((x) => x !== s) : [...l, s].sort()));
  const go = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await save(d.date, on);
      setMsg({ tone: 'ok', text: on.length ? 'Saved.' : 'Saved: not available.' });
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
    setBusy(false);
  };
  return (
    <li className="rounded-xl border border-white/10 bg-ink p-4">
      <p className="font-semibold text-bone">{dayText(d.date)}</p>
      {d.matches?.map((m) => <p key={`${m.seriesName}-${m.no}`} className="text-xs text-mist">{m.seriesName} · match {m.no} v {m.opponent}</p>)}
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        {slots.map((s) => (
          <button key={s} type="button" disabled={closed} aria-pressed={on.includes(s)} onClick={() => toggle(s)} className={`rounded-lg border px-2 py-3 text-sm font-semibold transition disabled:opacity-50 ${on.includes(s) ? 'border-[#c9a24b] bg-[#c9a24b]/15 text-[#c9a24b]' : 'border-white/20 text-mist'}`}>{label(s)}</button>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-smoke">India time (IST). Mark every time you are free{allowNone ? `, at least ${min} (or none if you are not available)` : `, at least ${min}`}.</p>
      {closed ? <p className="mt-2 text-xs text-smoke">Marking is closed for this day.</p> : (
        <button type="button" disabled={busy || (on.length < min && !(allowNone && on.length === 0))} onClick={() => void go()} className={`${btn} mt-3 w-full sm:w-auto`} style={btnGold}>SAVE</button>
      )}
      {msg && <div className="mt-2"><Note tone={msg.tone}>{msg.text}</Note></div>}
    </li>
  );
}

export default function SlotDays({ days, slots, min, save, allowNone = false }: { days: AvailDay[]; slots: string[]; min: number; save: (date: string, slots: string[]) => Promise<void>; allowNone?: boolean }) {
  return <ul className="space-y-3">{days.map((d) => <Day key={d.date} d={d} slots={slots} min={min} save={save} allowNone={allowNone} />)}</ul>;
}
