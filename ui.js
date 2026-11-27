import { renderMarkdownSafe } from './messages.js';
import { MEMORY_LAYERS } from './memory.js';
import { PROVIDERS } from './providers.js';

export function applyTheme(themeId) {
  document.documentElement.setAttribute('data-theme', themeId || 'black-deep');
}

export function renderChatList(container, state, filterQuery = '', tab = 'active') {
  container.innerHTML = '';
  const q = filterQuery.trim().toLowerCase();

  const filtered = state.chats.filter((c) => {
    if (tab === 'archived' && !c.archived) return false;
    if (tab === 'active' && c.archived) return false;
    if (!q) return true;
    const inTitle = c.title.toLowerCase().includes(q);
    const inMsgs = c.messages.some((m) => m.content.toLowerCase().includes(q));
    return inTitle || inMsgs;
  });

  const pinned = filtered.filter((c) => c.pinned);
  const regular = filtered.filter((c) => !c.pinned);

  if (pinned.length) {
    const lbl = document.createElement('div');
    lbl.className = 'chat-group-label';
    lbl.textContent = 'المحادثات المثبتة';
    container.appendChild(lbl);
    pinned.forEach((c) => container.appendChild(buildChatRow(c, state.activeChatId)));
  }

  if (regular.length) {
    const lbl = document.createElement('div');
    lbl.className = 'chat-group-label';
    lbl.textContent = tab === 'archived' ? 'الأرشيف' : 'المحادثات';
    container.appendChild(lbl);
    regular.forEach((c) => container.appendChild(buildChatRow(c, state.activeChatId)));
  }

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:18px;text-align:center;color:var(--text-muted);font-size:13px;';
    empty.textContent = 'لا توجد محادثات مطابقة';
    container.appendChild(empty);
  }
}

function buildChatRow(chat, activeChatId) {
  const row = document.createElement('div');
  row.className = 'chat-item' + (chat.id === activeChatId ? ' active' : '');
  row.dataset.chatId = chat.id;

  const title = document.createElement('span');
  title.className = 'chat-item-title';
  title.textContent = (chat.pinned ? '📌 ' : '') + chat.title;

  const actions = document.createElement('div');
  actions.className = 'chat-item-actions';
  actions.innerHTML = `
    <button class="icon-btn-xs" data-action="pin" title="تثبيت">${chat.pinned ? '★' : '☆'}</button>
    <button class="icon-btn-xs" data-action="archive" title="أرشفة">📥</button>
    <button class="icon-btn-xs" data-action="delete" title="حذف">🗑</button>
  `;

  row.appendChild(title);
  row.appendChild(actions);
  return row;
}

export function renderMessages(container, chat) {
  container.innerHTML = '';
  if (!chat || !chat.messages.length) {
    container.innerHTML = `
      <div class="empty-state">
        <h2>أهلاً بيك في طيف</h2>
        <p>مساعدك الشخصي السحابي. اكتب رسالتك تحت، واستخدم زر الإرسال (مفتاح Enter ينزل سطر جديد).</p>
      </div>
    `;
    return;
  }

  chat.messages.forEach((msg) => {
    const row = document.createElement('div');
    row.className = `message-row ${msg.role}`;
    row.id = msg.id;

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    if (msg.quote) {
      const qBox = document.createElement('div');
      qBox.className = 'quote-box';
      qBox.dataset.targetMsg = msg.quote.id;
      qBox.innerHTML = `
        <div class="quote-author">اقتباس من: ${msg.quote.author}</div>
        <div>${msg.quote.excerpt}</div>
      `;
      bubble.appendChild(qBox);
    }

    const contentDiv = document.createElement('div');
    contentDiv.className = 'msg-content';
    contentDiv.innerHTML = renderMarkdownSafe(msg.content);
    bubble.appendChild(contentDiv);

    const footer = document.createElement('div');
    footer.className = 'msg-footer';

    const metaInfo = document.createElement('span');
    if (msg.role === 'assistant' && msg.meta?.model) {
      metaInfo.textContent = `${msg.meta.model}${msg.meta.latencyMs ? ` • ${msg.meta.latencyMs}ms` : ''}`;
    } else {
      metaInfo.textContent = new Date(msg.createdAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    }

    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    actions.innerHTML = `
      <button class="msg-action-btn" data-msg-action="quote" data-msg-id="${msg.id}">اقتباس</button>
      <button class="msg-action-btn" data-msg-action="copy" data-msg-id="${msg.id}">نسخ</button>
      ${msg.role === 'user' ? `<button class="msg-action-btn" data-msg-action="edit" data-msg-id="${msg.id}">تعديل</button>` : ''}
      ${msg.role === 'assistant' ? `<button class="msg-action-btn" data-msg-action="regen" data-msg-id="${msg.id}">إعادة توليد</button>` : ''}
      <button class="msg-action-btn" data-msg-action="branch" data-msg-id="${msg.id}">فرع</button>
      <button class="msg-action-btn" data-msg-action="delete" data-msg-id="${msg.id}">حذف</button>
    `;

    footer.appendChild(metaInfo);
    footer.appendChild(actions);

    row.appendChild(bubble);
    row.appendChild(footer);
    container.appendChild(row);
  });
}

export function renderMemoryModalContent(container, state) {
  container.innerHTML = `
    <div class="form-group">
      <label>إضافة معلومة يدوية إلى ذاكرة طيف</label>
      <select id="mem-layer-select" class="form-control">
        ${Object.entries(MEMORY_LAYERS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}
      </select>
      <input id="mem-cat-input" class="form-control" placeholder="التصنيف أو اسم المشروع (مثلاً: تفضيلات، TAIF Ai)" />
      <textarea id="mem-text-input" class="form-control" rows="2" placeholder="اكتب المعلومة المهمة هنا..."></textarea>
      <button id="mem-add-btn" class="btn-primary">حفظ في الذاكرة</button>
    </div>
    <hr style="border-color:var(--border-color);opacity:0.4;">
    <div id="mem-list-container" style="display:flex;flex-direction:column;gap:8px;">
      ${state.memories.map((m) => `
        <div class="memory-card">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <span class="memory-badge">${MEMORY_LAYERS[m.layer] || m.layer} • ${m.category}</span>
            <button class="icon-btn-xs" data-del-mem="${m.id}">حذف</button>
          </div>
          <div>${m.content}</div>
          <div style="font-size:11px;color:var(--text-muted);">المصدر: ${m.source}</div>
        </div>
      `).join('')}
    </div>
  `;
}

export function renderModelsModalContent(container, state) {
  container.innerHTML = Object.entries(PROVIDERS).map(([provKey, prov]) => `
    <div class="form-group">
      <label>${prov.name}</label>
      ${prov.models.map((mod) => `
        <button class="theme-option ${state.activeProvider === provKey && state.activeModel === mod ? 'active' : ''}"
          data-select-provider="${provKey}" data-select-model="${mod}">
          <span>${mod}</span>
          <span>${state.activeProvider === provKey && state.activeModel === mod ? '✓ نشط' : 'اختيار'}</span>
        </button>
      `).join('')}
    </div>
  `).join('');
}
