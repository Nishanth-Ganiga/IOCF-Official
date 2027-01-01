import { useEffect, useState } from 'react';
import { api, type Notice } from '../../data/commandApi';

/** A bell at the bottom right for every signed-in account: the notices the site sent (a match set up, an umpire assigned, a result, a report). */
export default function NotificationsBell({ nav, canOpen }: { nav: (...parts: string[]) => void; canOpen: boolean }) {
  const [list, setList] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let stop = false;
    const load = () => api.notifications().then((r) => { if (!stop) { setList(r.notifications); setUnread(r.unread); } }, () => undefined);
    void load();
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 60000);
    return () => { stop = true; window.clearInterval(id); };
  }, []);
  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && unread) void api.notificationsRead(true).then(() => setUnread(0), () => undefined);
  };
  return (
    <div className="fixed bottom-4 right-4 z-[70]">
      {open && (
        <div className="mb-3 max-h-[60vh] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-2xl border border-white/15 bg-ink-2 p-3 shadow-2xl">
          <p className="px-1 pb-2 text-[10px] font-semibold tracking-[0.2em] text-smoke">NOTIFICATIONS</p>
          {!list.length ? <p className="px-1 py-3 text-sm text-mist">Nothing yet.</p> : (
            <ul className="space-y-2">
              {list.map((n) => (
                <li key={n.id} className={`rounded-lg border p-3 text-sm ${n.read ? 'border-white/10' : 'border-[#c9a24b]/60 bg-[#c9a24b]/5'}`}>
                  <p className="font-semibold text-bone">{n.title}</p>
                  <p className="mt-0.5 text-mist">{n.text}</p>
                  <p className="mt-1 text-[10px] text-smoke">{new Date(n.at).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} IST{canOpen && n.link?.startsWith('match/') ? <button type="button" className="ml-3 font-semibold text-[#c9a24b]" onClick={() => { setOpen(false); nav('match', n.link!.slice(6)); }}>OPEN</button> : null}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <button type="button" onClick={toggle} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#c9a24b] bg-black/80 text-[#c9a24b] shadow-lg backdrop-blur">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden><path d="M6 9a6 6 0 1 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9Z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
        {unread > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-[#d9534f] px-1.5 text-[11px] font-bold text-white">{unread}</span>}
      </button>
    </div>
  );
}
