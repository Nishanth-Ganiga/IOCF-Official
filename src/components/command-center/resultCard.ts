import type { ScoreMatchView } from '../../data/commandApi';

const GOLD = '#c9a24b';
const oversText = (balls: number, per: number) => `${Math.floor(balls / per)}.${balls % per}`;

/** A shareable picture of a finished match (1080 x 1350): the scores, the result, the top performers and the Man of the Match. Drawn in the browser, nothing is uploaded. */
export function resultCardPng(m: ScoreMatchView): Promise<Blob> {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const bg = g.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#14161d');
  bg.addColorStop(1, '#07080b');
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = GOLD;
  g.lineWidth = 6;
  g.strokeRect(36, 36, W - 72, H - 72);
  g.textAlign = 'center';
  const text = (t: string, x: number, y: number, size: number, color: string, weight = '700', max = W - 160) => {
    g.font = `${weight} ${size}px "Helvetica Neue", Arial, sans-serif`;
    g.fillStyle = color;
    g.fillText(t, x, y, max);
  };
  text('IOCF', W / 2, 130, 64, GOLD);
  text('INTERNATIONAL ONLINE CRICKET FEDERATION', W / 2, 176, 24, '#9aa0ad', '600');
  text(`${m.seriesName ?? 'Match'} · Match ${m.no} · ${m.formatLabel}`.toUpperCase(), W / 2, 240, 28, '#c8ccd6', '600');
  const per = m.cfg.ballsPerOver;
  let y = 340;
  for (const i of m.innings) {
    text(i.batting, W / 2, y, 50, '#ffffff');
    text(`${i.runs}/${i.wickets}  (${oversText(i.balls, per)} ov)`, W / 2, y + 70, 64, GOLD);
    y += 190;
  }
  for (const r of m.superOvers) {
    text(`Super Over: ${r.map((i) => `${i.batting} ${i.runs}/${i.wickets}`).join('  ·  ')}`, W / 2, y - 40, 30, '#c8ccd6', '600');
    y += 30;
  }
  g.fillStyle = GOLD;
  g.fillRect(W / 2 - 120, y - 70, 240, 4);
  text(m.result?.text ?? '', W / 2, y, 46, '#ffffff');
  const bats = m.innings.flatMap((i) => i.batters.map((b) => ({ ...b, team: i.batting })));
  const bowls = m.innings.flatMap((i) => i.bowlers.map((w) => ({ ...w, team: i.bowling })));
  const topBat = [...bats].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
  const topBowl = [...bowls].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  y += 110;
  if (topBat) { text('TOP SCORER', W / 2, y, 22, '#9aa0ad', '600'); text(`${topBat.name} — ${topBat.runs} (${topBat.balls})`, W / 2, y + 46, 40, '#ffffff'); y += 120; }
  if (topBowl) { text('BEST BOWLER', W / 2, y, 22, '#9aa0ad', '600'); text(`${topBowl.name} — ${topBowl.wickets}/${topBowl.runs}`, W / 2, y + 46, 40, '#ffffff'); y += 120; }
  if (m.mom) { text('MAN OF THE MATCH', W / 2, y, 22, '#9aa0ad', '600'); text(m.mom, W / 2, y + 50, 48, GOLD); }
  text('iocf · scored on the IOCF website', W / 2, H - 70, 22, '#6f7583', '600');
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not draw the card'))), 'image/png'));
}
