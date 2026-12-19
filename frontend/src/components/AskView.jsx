import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Send } from 'lucide-react';
import { Md, Sheet } from './ui.jsx';
import { SUGGESTIONS, answer } from '../engine/analyst.js';
import { VIEWS } from './Chrome.jsx';

export default function AskView({ ctx }) {
  const [msgs, setMsgs] = useState(() => [{ who: 'bot', text: `Good morning. I answer from the live twin — no API key, nothing leaves your browser. ${answer('', ctx).text}` }]);
  const [q, setQ] = useState('');
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [msgs]);
  const ask = (text) => {
    const t = text.trim();
    if (!t) return;
    const a = answer(t, ctx);
    setMsgs((m) => [...m, { who: 'me', text: t }, { who: 'bot', ...a }]);
    setQ('');
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Sheet kicker="Ask SCOUT · local analyst" title="Questions to the desk" pad={false}>
        <div className="p-4 space-y-3 max-h-[62vh] min-h-[320px] overflow-y-auto" aria-live="polite">
          {msgs.map((m, i) =>
            m.who === 'me' ? (
              <div key={i} className="flex justify-end">
                <div className="bubble-me px-3.5 py-2 max-w-[85%] text-[14.5px]">{m.text}</div>
              </div>
            ) : (
              <div key={i} className="flex">
                <div className="bubble-bot px-3.5 py-2.5 max-w-[92%] text-[14.5px]">
                  <Md text={m.text} />
                  {(m.view || m.s != null) && (
                    <button
                      type="button"
                      className="mt-1.5 text-[12.5px] font-semibold text-pink-ink inline-flex items-center gap-1 hover:underline"
                      onClick={() => (m.s != null ? ctx.open(m.s, m.view || 'runway') : ctx.setView(m.view))}
                    >
                      Open {VIEWS.find((v) => v.id === (m.view || 'runway'))?.label} <ArrowRight size={13} />
                    </button>
                  )}
                </div>
              </div>
            ),
          )}
          <div ref={end} />
        </div>
        <form
          className="border-t-[1.5px] border-ink p-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            ask(q);
          }}
        >
          <input className="field flex-1" value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. what if Kaveri slips 8 days?" aria-label="Your question" />
          <button type="submit" className="btn hot" aria-label="Ask">
            <Send size={15} />
          </button>
        </form>
      </Sheet>
      <Sheet kicker="Try" title="Common questions">
        <div className="flex flex-wrap lg:flex-col gap-2">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="btn text-left !text-[13px] !font-semibold" onClick={() => ask(s)}>
              {s}
            </button>
          ))}
        </div>
        <div className="mt-3 text-[12px] text-ink-2 rule-dash pt-2">The Streamlit app’s LLM copilot needs server-side API keys. This one is deterministic and reads the same numbers you see on the other pages.</div>
      </Sheet>
    </div>
  );
}
