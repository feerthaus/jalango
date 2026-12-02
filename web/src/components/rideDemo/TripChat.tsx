import { Loader2, MessageCircle, Send } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { cn } from '@/lib/cn';
import { useT, type Msg } from '@/lib/i18n';
import { sendTripMessage, tripMessagesSince, type TripMessage } from '@/services/rideDemoService';

const POLL_MS = 4000;

/** Quick messages: one tap, safe while driving. */
const QUICK: Record<'passenger' | 'driver', Msg[]> = {
  passenger: [
    { ms: 'Saya di titik ambil.', en: 'I’m at the pickup point.' },
    { ms: 'Saya di lorong e-hailing.', en: 'I’m at the e-hailing lane.' },
    { ms: 'Tunggu sekejap, 5 minit.', en: 'Please wait, 5 minutes.' },
    { ms: 'Saya nampak kereta anda.', en: 'I can see your car.' },
  ],
  driver: [
    { ms: 'Saya dalam perjalanan.', en: 'I’m on my way.' },
    { ms: 'Saya dah sampai di titik ambil.', en: 'I’m at the pickup point.' },
    { ms: 'Jem sikit, lewat ~5 minit.', en: 'A bit of traffic, ~5 minutes late.' },
    { ms: 'Anda di mana?', en: 'Where are you?' },
  ],
};

/**
 * Chat between the passenger and the driver of one booking (R3), e.g. to
 * meet at the airport. Text only; the other side never sees an account id.
 */
export function TripChat({ tripId, role, open: openProp }: { tripId: string; role: 'passenger' | 'driver'; open?: boolean }) {
  const [t, lang] = useT();
  const [open, setOpen] = useState(Boolean(openProp));
  const [items, setItems] = useState<TripMessage[]>([]);
  const [seen, setSeen] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const last = useRef(0);
  const list = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const fresh = await tripMessagesSince(tripId, last.current);
      if (fresh.length) {
        last.current = fresh[fresh.length - 1].id;
        setItems((x) => [...x, ...fresh]);
      }
    } catch {
      /* next poll */
    }
  }, [tripId]);

  useEffect(() => {
    last.current = 0;
    setItems([]);
    setSeen(0);
    void load();
    const id = window.setInterval(() => void load(), POLL_MS);
    return () => window.clearInterval(id);
  }, [load]);

  useEffect(() => {
    if (open) {
      setSeen(items.length ? items[items.length - 1].id : 0);
      list.current?.scrollTo({ top: list.current.scrollHeight });
    }
  }, [open, items]);

  const unread = items.filter((m) => !m.mine && m.id > seen).length;

  const send = async (body: string) => {
    const b = body.trim();
    if (!b) return;
    setBusy(true);
    setError(null);
    try {
      await sendTripMessage(tripId, b);
      setText('');
      await load();
    } catch {
      setError(t('Mesej tidak dihantar. Cuba lagi.', 'The message wasn’t sent. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="relative inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-ink-500/10 py-2.5 text-sm font-semibold">
        <MessageCircle className="size-4" /> {role === 'passenger' ? t('Chat dengan pemandu', 'Chat with the driver') : t('Chat dengan penumpang', 'Chat with the passenger')}
        {unread > 0 && <span className="absolute right-3 grid min-w-5 place-items-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <Sheet title={role === 'passenger' ? t('Chat dengan pemandu', 'Chat with the driver') : t('Chat dengan penumpang', 'Chat with the passenger')} onClose={() => setOpen(false)}>
          <div ref={list} className="max-h-[40dvh] space-y-1.5 overflow-y-auto py-1">
            {items.length === 0 ? (
              <p className="py-4 text-center text-sm text-ink-500">{t('Belum ada mesej.', 'No messages yet.')}</p>
            ) : (
              items.map((m) => (
                <p key={m.id} className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-sm', m.mine ? 'ml-auto bg-jade-500 text-ink-950' : 'bg-ink-100 dark:bg-ink-800')}>
                  {m.body}
                  <span className="mt-0.5 block text-[10px] opacity-70">{new Date(m.created_at).toLocaleTimeString(lang === 'en' ? 'en-MY' : 'ms-MY', { hour: 'numeric', minute: '2-digit' })}</span>
                </p>
              ))
            )}
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {QUICK[role].map((q) => (
              <button key={q.ms} type="button" disabled={busy} onClick={() => void send(t(q))} className="rounded-full bg-ink-100 px-3 py-1.5 text-xs font-semibold dark:bg-ink-800">
                {t(q)}
              </button>
            ))}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder={t('Tulis mesej…', 'Write a message…')} aria-label={t('Mesej', 'Message')} className="min-w-0 flex-1 rounded-xl bg-ink-100 px-3 py-2.5 text-base dark:bg-ink-800" />
            <button type="submit" disabled={busy || !text.trim()} aria-label={t('Hantar', 'Send')} className="grid size-11 place-items-center rounded-xl bg-jade-500 text-ink-950 disabled:opacity-40">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </button>
          </form>
          {error && <p role="alert" className="mt-1 text-xs text-red-600">{error}</p>}
          <p className="mt-2 text-[11px] text-ink-500">{t('Jangan chat semasa memandu: guna butang pantas bila berhenti. Mesej dipadam bersama tempahan.', 'Don’t chat while driving: use the quick buttons when stopped. Messages are deleted with the booking.')}</p>
        </Sheet>
      )}
    </>
  );
}
