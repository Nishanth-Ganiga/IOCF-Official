import { useMemo, useState } from 'react';
import { paletteOf, type BoardTheme } from '../../data/commandCenter/boardConfig';
import { FORMAT_CHOICES, FORMAT_WEIGHTS, OPPONENT_CHOICES, OPPONENT_FACTORS, scoreBothSides, type Relation, type SeriesScore } from '../../data/scoring.mjs';
import { field } from './Iocf2Ui';

const num = (v: string) => (v.trim() === '' ? 0 : Number(v));
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
const OUTCOME = { win: 'Series won', draw: 'Series drawn', loss: 'Series lost' } as const;

function Side({ title, s, accent }: { title: string; s: SeriesScore; accent: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-2 p-5">
      <p className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: accent }}>{title}</p>
      {!s.ok ? (
        <p className="mt-3 text-sm text-mist">{s.problem}</p>
      ) : (
        <>
          <p className="mt-2 font-display text-5xl tracking-wide text-bone">{signed(s.score)}<span className="ml-2 text-base text-mist">points</span></p>
          <p className="mt-1 text-sm text-mist">{OUTCOME[s.outcome]}</p>
          <ul className="mt-4 space-y-1.5 text-sm">
            {s.lines.map((l) => (
              <li key={l.why} className="flex justify-between gap-3 border-l border-white/20 pl-3 text-bone">
                <span>{l.why}</span>
                <span className={l.points < 0 ? 'text-[#e5132b]' : 'text-mist'}>{signed(l.points)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-[12px] leading-relaxed text-smoke">
            {s.negative ? `(${s.positive} × ${s.weight} × ${s.factor}) + (${s.negative} × ${s.weight} ÷ ${s.factor})` : `${s.positive} × ${s.weight} (format) × ${s.factor} (opponent)`} = <b className="text-bone">{signed(s.score)}</b>
          </p>
        </>
      )}
    </div>
  );
}

/** A guide to the IOCF 2.0 scoring: enter a series result and see the points each board would earn. */
export default function ScoreCalculator({ theme }: { theme: BoardTheme }) {
  const pal = paletteOf(theme);
  const [format, setFormat] = useState('T20');
  const [relation, setRelation] = useState<Relation>('same');
  const [won, setWon] = useState('3');
  const [lost, setLost] = useState('0');
  const [drawn, setDrawn] = useState('0');
  const out = useMemo(() => scoreBothSides({ format, won: num(won), lost: num(lost), drawn: num(drawn), relation }), [format, relation, won, lost, drawn]);
  const label = 'mb-1 block text-[10px] font-semibold tracking-[0.2em] text-smoke';
  const digits = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(e.target.value.replace(/[^0-9]/g, '').slice(0, 2));
  return (
    <div className="mt-6 space-y-6">
      <section className="rounded-2xl border border-white/10 bg-ink-2 p-5">
        <p className="text-[11px] font-semibold tracking-[0.24em]" style={{ color: pal.highlight }}>SCORE CALCULATOR</p>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-mist">
          Try a series result and see the points each board would earn. Beating a stronger board is worth more, a longer format counts more, and a clean sweep earns a bonus.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block">
            <span className={label}>FORMAT</span>
            <select className={field} value={format} onChange={(e) => setFormat(e.target.value)}>
              {FORMAT_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label} (×{FORMAT_WEIGHTS[f.id]})</option>)}
            </select>
          </label>
          <label className="block lg:col-span-2">
            <span className={label}>YOUR OPPONENT IS</span>
            <select className={field} value={relation} onChange={(e) => setRelation(e.target.value as Relation)}>
              {OPPONENT_CHOICES.map((o) => <option key={o.id} value={o.id}>{o.label} (×{OPPONENT_FACTORS[o.id]})</option>)}
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2 sm:col-span-2 lg:col-span-2">
            <label className="block"><span className={label}>MATCHES WON</span><input className={field} inputMode="numeric" value={won} onChange={digits(setWon)} /></label>
            <label className="block"><span className={label}>MATCHES LOST</span><input className={field} inputMode="numeric" value={lost} onChange={digits(setLost)} /></label>
            <label className="block"><span className={label}>DRAWN</span><input className={field} inputMode="numeric" value={drawn} onChange={digits(setDrawn)} /></label>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <Side title={`${theme.name.toUpperCase()} (YOU)`} s={out.you} accent={pal.highlight} />
        <Side title="YOUR OPPONENT" s={out.opponent} accent="#9a99a6" />
      </div>

      <p className="text-[12px] leading-relaxed text-smoke">
        A guide to the IOCF 2.0 scoring rules for a series between two boards. The real score is worked out by IOCF from the recorded result. Tournaments, awards and activity are scored separately, and a series with three or more boards averages the opponent factor.
      </p>
    </div>
  );
}
