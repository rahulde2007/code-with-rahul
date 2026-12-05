import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import { useLocation } from 'react-router-dom';
import './ChatWidget.css';

type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

const ChatWidget = () => {
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoaderVisible, setIsLoaderVisible] = useState(
    () => document.body.classList.contains('km-loading'),
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const updateLoaderVisibility = () => {
      setIsLoaderVisible(document.body.classList.contains('km-loading'));
    };

    updateLoaderVisibility();
    const observer = new MutationObserver(updateLoaderVisibility);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const shouldHide =
    isLoaderVisible ||
    location.pathname === '/contact' ||
    location.pathname === '/admin' ||
    location.pathname.startsWith('/contact/') ||
    location.pathname.startsWith('/admin/');

  if (shouldHide) return null;

  const sendMessage = async (event?: FormEvent) => {
    event?.preventDefault();
    const trimmedInput = input.trim();
    if (!trimmedInput || isLoading) return;

    const userMessage: ChatMessage = { role: 'user', content: trimmedInput };
    const nextMessages = [...messages, userMessage].slice(-12);
    setMessages(nextMessages);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: nextMessages.slice(-12) }),
      });
      const data = await response.json() as { reply?: string; error?: string };

      if (!response.ok) {
        throw new Error(data.error || 'Chat is unavailable.');
      }

      setMessages((current) => [
        ...current,
        { role: 'assistant', content: data.reply || 'No reply was received.' },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          role: 'assistant',
          content: error instanceof Error ? error.message : 'Chat is unavailable.',
        },
      ]);
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  return (
    <div className="chat-widget">
      {isOpen && (
        <section className="chat-widget__panel" role="dialog" aria-label="Chat with Rahul De">
          <header className="chat-widget__header">
            <h2>Ask me anything</h2>
            <button
              type="button"
              className="chat-widget__close"
              aria-label="Close chat"
              onClick={() => setIsOpen(false)}
            >
              <X size={18} />
            </button>
          </header>

          <div className="chat-widget__messages" aria-live="polite">
            {messages.length === 0 && (
              <div className="chat-widget__empty">Start a conversation.</div>
            )}
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={`chat-widget__message chat-widget__message--${message.role}`}
              >
                {message.content}
              </div>
            ))}
            {isLoading && (
              <div className="chat-widget__typing" aria-label="Chatbot is typing">
                <span />
                <span />
                <span />
              </div>
            )}
            <div ref={messageEndRef} />
          </div>

          <form className="chat-widget__composer" onSubmit={sendMessage}>
            <div className="chat-widget__input-glow">
              <div className="chat-widget__glow" aria-hidden="true" />
              <div className="chat-widget__dark-frame" aria-hidden="true" />
              <div className="chat-widget__dark-frame" aria-hidden="true" />
              <div className="chat-widget__dark-frame" aria-hidden="true" />
              <div className="chat-widget__white-frame" aria-hidden="true" />
              <div className="chat-widget__border-frame" aria-hidden="true" />
              <div className="chat-widget__input-box">
                <textarea
                  ref={inputRef}
                  className="chat-widget__input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  maxLength={500}
                  rows={2}
                  placeholder="Type a message"
                />
                <button
                  type="submit"
                  className="chat-widget__send"
                  aria-label="Send message"
                  disabled={!input.trim()}
                >
                  <Send size={18} />
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      <button
        type="button"
        className="chat-widget__button"
        style={{ backgroundColor: '#000000', width: '40px', height: '40px' }}
        aria-label={isOpen ? 'Close chat' : 'Open chat'}
        onClick={() => setIsOpen((open) => !open)}
      >
        <img
          src="/assets/chatbot-logo.jpg"
          alt="Chatbot"
          className="rounded-full"
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </button>
    </div>
  );
};

export default ChatWidget;
