import { useState } from 'react';
import { api, type BoardScoreMatch, type ScoreMatchView } from '../../data/commandApi';
import { Note, Panel, btn, btnGhost, btnGold, errText, field, useLoad } from './Iocf2Ui';
import SlotDays from './SlotDays';
import { Card } from './UmpireScoring';
import type { BoardTheme } from '../../data/commandCenter/boardConfig';

/** Board module: the times the board can play the day before a match, its matches scored on the website (live, read only), and a button to report a problem. */
export default function MatchCentre({ theme }: { theme: BoardTheme }) {
  const slug = theme.slug;
  const avail = useLoad(() => api.boardAvailability(slug), [slug]);
  const list = useLoad(() => api.boardScoreMatches(slug), [slug]);
  const [open, setOpen] = useState<string | null>(null);
  const [card, setCard] = useState<ScoreMatchView | null>(null);
  const [report, setReport] = useState<BoardScoreMatch | null>(null);
  const [reason, setReason] = useState('');
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const show = async (m: BoardScoreMatch) => {
    if (open === m.id) { setOpen(null); return; }
    setOpen(m.id);
    setCard(null);
    try { setCard(await api.boardScoreMatch(slug, m.id)); } catch (e) { setMsg({ tone: 'error', text: errText(e) }); }
  };
  const send = async () => {
    if (!report) return;
    try {
      await api.boardScoreReport(slug, report.id, reason);
      setMsg({ tone: 'ok', text: 'Your report was sent to the administrator.' });
      setReport(null);
      setReason('');
      await list.reload();
    } catch (e) {
      setMsg({ tone: 'error', text: errText(e) });
    }
  };
  return (
    <div className="space-y-5">
      {msg && <Note tone={msg.tone}>{msg.text}</Note>}
      <Panel title="WHEN CAN YOUR BOARD PLAY?">
        <p className="mb-3 text-sm text-mist">Before a match day, mark every time your board can play (at least 3). The administrator picks the time and the umpire from what both boards and the umpires marked. Marking closes when the match day starts.</p>
        {avail.error && <Note tone="error">{avail.error}</Note>}
        {!avail.data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !avail.data.days.length ? <p className="text-sm text-mist">Your board has no scheduled match in the next two months.</p> : (
          <SlotDays days={avail.data.days} slots={avail.data.slots} min={avail.data.min} save={(d, s) => api.boardAvailabilitySet(slug, d, s).then(() => undefined)} />
        )}
      </Panel>
      <Panel title="YOUR MATCHES SCORED ON THE SITE">
        {list.error && <Note tone="error">{list.error}</Note>}
        {!list.data ? <p className="text-sm text-smoke" aria-busy="true">Loading…</p> : !list.data.length ? <p className="text-sm text-mist">None yet.</p> : (
          <ul className="space-y-3">
            {list.data.map((m) => (
              <li key={m.id} className="rounded-xl border border-white/10 bg-ink p-4">
                <p className="text-[11px] tracking-[0.14em] text-smoke">{m.seriesName.toUpperCase()} · MATCH {m.no} · {m.format}</p>
                <p className="mt-1 text-lg font-semibold text-bone">{m.names[0]} v {m.names[1]}{m.status === 'live' && <span className="ml-2 rounded-full bg-[#d9534f] px-2 py-0.5 align-middle text-[10px] font-bold text-white">LIVE</span>}</p>
                <p className="mt-1 text-sm text-mist">{m.score.join(' · ') || m.date || ''}{m.result ? ` — ${m.result}` : ''}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => void show(m)} className={`${btnGhost} !w-auto`}>{open === m.id ? 'HIDE SCORECARD' : 'VIEW SCORECARD'}</button>
                  {m.canReport && !m.reported && <button type="button" onClick={() => setReport(m)} className={`${btnGhost} !w-auto`}>REPORT A PROBLEM</button>}
                  {m.reported && <span className="self-center text-xs text-smoke">Reported</span>}
                </div>
                {open === m.id && card && <div className="mt-3 grid gap-3 lg:grid-cols-2">{[...card.innings, ...card.superOvers.flat()].map((i, k) => <Card key={k} inn={i} per={card.cfg.ballsPerOver} squad={[]} />)}</div>}
              </li>
            ))}
          </ul>
        )}
        {report && (
          <div className="mt-4 rounded-xl border border-[#d9534f]/40 p-4">
            <p className="text-sm text-bone">Report a problem with {report.names[0]} v {report.names[1]}. You have 24 hours after the end of the match. The administrator checks the digit record; nothing changes until they decide.</p>
            <textarea className={`${field} mt-3 min-h-[5rem]`} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="What is wrong? (for example: over 3, the batting digits were not what we sent)" />
            <div className="mt-3 flex gap-2">
              <button type="button" disabled={reason.trim().length < 5} onClick={() => void send()} className={`${btn} !w-auto`} style={btnGold}>SEND THE REPORT</button>
              <button type="button" onClick={() => setReport(null)} className={`${btnGhost} !w-auto`}>CANCEL</button>
            </div>
          </div>
        )}
      </Panel>
    </div>
  );
}
