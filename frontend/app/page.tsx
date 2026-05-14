'use client';

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
} from 'react';

type Role = 'user' | 'bot';
type Message = { role: Role; text: string };

const EXAMPLES = [
  'ROMEO:',
  'To be, or not to be,',
  'KING HENRY:\nMy lords,',
  'Once upon a time',
];

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const scrollToBottom = useCallback(() => {
    const el = mainRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, scrollToBottom]);

  const autoresize = () => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
  };

  const onInputChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    requestAnimationFrame(autoresize);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  const clearChat = () => {
    abortRef.current?.abort();
    setMessages([]);
  };

  const usePrompt = (text: string) => {
    setInput(text);
    requestAnimationFrame(() => {
      autoresize();
      textareaRef.current?.focus();
    });
  };

  const appendToLastBot = (chunk: string) => {
    setMessages((prev) => {
      const next = prev.slice();
      const last = next[next.length - 1];
      if (last && last.role === 'bot') {
        next[next.length - 1] = { ...last, text: last.text + chunk };
      }
      return next;
    });
  };

  const send = async () => {
    const prompt = input.trim();
    if (!prompt || streaming) return;

    setMessages((prev) => [
      ...prev,
      { role: 'user', text: prompt },
      { role: 'bot', text: '' },
    ]);
    setInput('');
    requestAnimationFrame(autoresize);
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const resp = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, max_tokens: 500, temperature: 1.0 }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        appendToLastBot(decoder.decode(value, { stream: true }));
      }
    } catch (err) {
      const e = err as Error;
      if (e.name !== 'AbortError') {
        appendToLastBot(`\n[error: ${e.message}]`);
      }
    } finally {
      setStreaming(false);
      abortRef.current = null;
      textareaRef.current?.focus();
    }
  };

  const showEmpty = messages.length === 0;

  return (
    <div className="app">
      <header>
        <div className="title">
          <span className="dot" />
          <span>Tiny Shakespeare GPT</span>
          <span className="subtitle">· character-level transformer</span>
        </div>
        <button className="clear-btn" onClick={clearChat}>
          New chat
        </button>
      </header>

      <main ref={mainRef}>
        <div className="chat">
          {showEmpty && (
            <div className="empty-state">
              <h1>Hark, what news?</h1>
              <p>Type a prompt and the model will continue it in Shakespeare&apos;s tongue.</p>
              <p style={{ fontSize: 12 }}>
                This is a text-continuation model, not a chatbot — it doesn&apos;t answer
                questions, it babbles.
              </p>
              <div className="examples">
                {EXAMPLES.map((ex) => (
                  <button key={ex} className="example" onClick={() => usePrompt(ex)}>
                    {ex.replace(/\n/g, ' ⏎ ')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m, i) => {
            const isLastBot =
              m.role === 'bot' && i === messages.length - 1 && streaming;
            return (
              <div key={i} className={`msg ${m.role}`}>
                {m.text}
                {isLastBot && <span className="cursor" />}
              </div>
            );
          })}
        </div>
      </main>

      <div className="composer-wrap">
        <div className="composer-inner">
          <div className="composer">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={onInputChange}
              onKeyDown={onKeyDown}
              placeholder="Enter a prompt…"
              rows={1}
              autoFocus
            />
            <button
              className="send-btn"
              onClick={send}
              disabled={streaming || !input.trim()}
              title="Send (Enter)"
            >
              ↑
            </button>
          </div>
          <div className="meta">Enter to send · Shift+Enter for newline</div>
        </div>
      </div>
    </div>
  );
}
