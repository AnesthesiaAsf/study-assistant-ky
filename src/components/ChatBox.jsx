import React, { useEffect, useRef, useState } from 'react';

// 通用聊天组件：用于苏格拉底教学与模拟面试
export default function ChatBox({ messages, onSend, placeholder, disabled }) {
  const [input, setInput] = useState('');
  const boxRef = useRef(null);

  useEffect(() => {
    if (boxRef.current) boxRef.current.scrollTop = boxRef.current.scrollHeight;
  }, [messages]);

  const submit = () => {
    const v = input.trim();
    if (!v || disabled) return;
    onSend(v);
    setInput('');
  };

  return (
    <div>
      <div className="chat-box" ref={boxRef}>
        {messages.map((m, i) => (
          <div key={i} className={'chat-msg ' + (m.sender === 'user' ? 'user' : 'ai')}>
            {m.content}
          </div>
        ))}
        {!messages.length && <div className="muted" style={{ textAlign: 'center', padding: 20 }}>开始对话吧</div>}
      </div>
      <div className="chat-input-row">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder={placeholder || '输入你的回答...'}
          disabled={disabled}
        />
        <button className="btn" onClick={submit} disabled={disabled || !input.trim()}>发送</button>
      </div>
    </div>
  );
}
