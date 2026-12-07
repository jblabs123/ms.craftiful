import { useEffect, useRef, useState } from 'react';
import { formatDateTime } from '@craftiful/shared';
import type { Message, MessageSender } from '@craftiful/shared';
import { errorMessage } from '../api';
import { DesignThumb, ErrorText, validateFile } from './common';

interface ChatProps {
  /** Which side this screen is: own messages are shown on the right. */
  me: MessageSender;
  messages: Message[];
  onSend: (body: string, file: File | null) => Promise<void>;
  otherName: string;
  disabled?: boolean;
}

export function Chat({ me, messages, onSend, otherName, disabled }: ChatProps) {
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!body.trim() && !file) return;
    setBusy(true);
    setError(null);
    try {
      await onSend(body.trim(), file);
      setBody('');
      setFile(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat">
      <div className="chat-list" ref={listRef}>
        {messages.length === 0 && <p className="muted center">No messages yet. Say hi to {otherName}!</p>}
        {messages.map((m) => (
          <div key={m.id} className={`bubble ${m.sender === me ? 'mine' : 'theirs'}`}>
            {m.attachment_url && <DesignThumb url={m.attachment_url} alt="Attachment" size={160} />}
            {m.body && <p>{m.body}</p>}
            <small>
              {m.sender === me ? 'You' : otherName} · {formatDateTime(m.created_at)}
            </small>
          </div>
        ))}
      </div>
      <form className="chat-form" onSubmit={send}>
        <label className="btn ghost attach" title="Attach a PNG, JPG, WEBP or PDF">
          Attach
          <input
            type="file"
            hidden
            accept="image/png,image/jpeg,image/webp,application/pdf"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (!f) return;
              const problem = validateFile(f);
              setError(problem);
              if (!problem) setFile(f);
            }}
          />
        </label>
        <input
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={file ? `Attached: ${file.name}` : 'Type a message…'}
          maxLength={2000}
          disabled={disabled}
        />
        <button className="btn primary" disabled={busy || disabled || (!body.trim() && !file)}>
          Send
        </button>
      </form>
      {file && (
        <p className="muted small">
          Attached {file.name}{' '}
          <button className="link" onClick={() => setFile(null)}>
            remove
          </button>
        </p>
      )}
      <ErrorText>{error}</ErrorText>
    </div>
  );
}
