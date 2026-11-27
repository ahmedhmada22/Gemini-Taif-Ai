export function createMessage({ role, content, quote = null, meta = {} }) {
  return {
    id: 'msg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    role,
    content,
    quote,
    meta,
    createdAt: new Date().toISOString(),
    editHistory: []
  };
}

export function editUserMessage(chat, messageId, newContent) {
  const idx = chat.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return { removedCount: 0 };
  const target = chat.messages[idx];
  const removedMessages = chat.messages.slice(idx + 1);

  target.editHistory.push({
    previousContent: target.content,
    editedAt: new Date().toISOString(),
    archivedBranch: removedMessages
  });
  target.content = newContent;
  chat.messages = chat.messages.slice(0, idx + 1);
  chat.updatedAt = new Date().toISOString();
  return { removedCount: removedMessages.length };
}

export function deleteMessage(chat, messageId, cascade = false) {
  const idx = chat.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return;
  if (cascade) {
    chat.messages = chat.messages.slice(0, idx);
  } else {
    chat.messages.splice(idx, 1);
  }
  chat.updatedAt = new Date().toISOString();
}

export function renderMarkdownSafe(text) {
  if (!text) return '';
  let escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  escaped = escaped.replace(/```([a-zA-Z0-9_-]*)
([\s\S]*?)```/g, (_, lang, code) => {
    const label = lang || 'code';
    const encoded = encodeURIComponent(code.trim());
    return `<div class="code-header"><span>${label}</span><button class="copy-code-btn" data-code="${encoded}">نسخ الكود</button></div><pre><code>${code}</code></pre>`;
  });

  escaped = escaped.replace(/`([^`]+)`/g, '<code style="background:rgba(255,255,255,0.08);padding:1px 5px;border-radius:4px;direction:ltr;display:inline-block;">$1</code>');
  escaped = escaped.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/
/g, '<br>');
  return escaped;
}
