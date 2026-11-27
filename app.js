import { loadState, saveState, exportBackup, importBackup } from './storage.js';
import { createChat, getActiveChat, updateChatDraft, branchFromMessage } from './conversations.js';
import { createMessage, editUserMessage, deleteMessage } from './messages.js';
import { addMemory, detectManualSaveCommand, retrieveRelevantMemories } from './memory.js';
import { buildSystemPrompt } from './persona.js';
import { sendChatCompletion } from './providers.js';
import { applyTheme, renderChatList, renderMessages, renderMemoryModalContent, renderModelsModalContent } from './ui.js';

let state = loadState();
let sidebarTab = 'active';
let activeQuote = null;
let isGenerating = false;

if (!state.chats.length) {
  createChat(state, { title: 'بداية مع طيف' });
  saveState(state);
} else if (!state.activeChatId) {
  state.activeChatId = state.chats[0].id;
}

const el = {
  splash: document.getElementById('splash-screen'),
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebar-backdrop'),
  menuBtn: document.getElementById('menu-btn'),
  newChatBtn: document.getElementById('new-chat-btn'),
  chatSearch: document.getElementById('chat-search'),
  chatList: document.getElementById('chat-list'),
  chatTitleDisplay: document.getElementById('chat-title-display'),
  connectionStatus: document.getElementById('connection-status'),
  statusDot: document.getElementById('status-dot'),
  modelPill: document.getElementById('model-pill'),
  messagesContainer: document.getElementById('messages-container'),
  scrollIndicator: document.getElementById('scroll-indicator'),
  replyPreviewBar: document.getElementById('reply-preview-bar'),
  replyPreviewText: document.getElementById('reply-preview-text'),
  cancelReplyBtn: document.getElementById('cancel-reply-btn'),
  messageInput: document.getElementById('message-input'),
  sendBtn: document.getElementById('send-btn'),
  modalOverlay: document.getElementById('modal-overlay'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  modalClose: document.getElementById('modal-close')
};

function init() {
  applyTheme(state.theme);
  updateNetworkStatus();
  refreshUI();

  setTimeout(() => {
    el.splash.classList.add('hidden');
  }, 550);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function updateNetworkStatus() {
  const online = navigator.onLine;
  el.statusDot.className = 'status-dot' + (online ? '' : ' offline');
  el.connectionStatus.textContent = online ? 'متصل' : 'غير متصل (وضع المسودة)';
}

window.addEventListener('online', updateNetworkStatus);
window.addEventListener('offline', updateNetworkStatus);

function refreshUI() {
  const chat = getActiveChat(state);
  renderChatList(el.chatList, state, el.chatSearch.value, sidebarTab);
  renderMessages(el.messagesContainer, chat);

  if (chat) {
    el.chatTitleDisplay.textContent = chat.title;
    el.messageInput.value = chat.draft || '';
    autoResizeTextarea();
  }
  el.modelPill.textContent = state.activeModel;
}

function autoResizeTextarea() {
  el.messageInput.style.height = 'auto';
  el.messageInput.style.height = Math.min(el.messageInput.scrollHeight, 140) + 'px';
}

el.menuBtn.addEventListener('click', () => {
  el.sidebar.classList.add('open');
  el.sidebarBackdrop.classList.add('open');
});

el.sidebarBackdrop.addEventListener('click', closeSidebar);
function closeSidebar() {
  el.sidebar.classList.remove('open');
  el.sidebarBackdrop.classList.remove('open');
}

document.querySelectorAll('.sidebar-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.sidebar-tab').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    sidebarTab = btn.dataset.tab;
    renderChatList(el.chatList, state, el.chatSearch.value, sidebarTab);
  });
});

el.chatSearch.addEventListener('input', () => {
  renderChatList(el.chatList, state, el.chatSearch.value, sidebarTab);
});

el.newChatBtn.addEventListener('click', () => {
  createChat(state);
  saveState(state);
  closeSidebar();
  refreshUI();
});

el.chatTitleDisplay.addEventListener('click', () => {
  const chat = getActiveChat(state);
  if (!chat) return;
  const next = prompt('تعديل اسم المحادثة:', chat.title);
  if (next && next.trim()) {
    chat.title = next.trim();
    saveState(state);
    refreshUI();
  }
});

el.chatList.addEventListener('click', (e) => {
  const item = e.target.closest('.chat-item');
  if (!item) return;
  const chatId = item.dataset.chatId;
  const chat = state.chats.find((c) => c.id === chatId);
  if (!chat) return;

  const actionBtn = e.target.closest('[data-action]');
  if (actionBtn) {
    e.stopPropagation();
    const act = actionBtn.dataset.action;
    if (act === 'pin') chat.pinned = !chat.pinned;
    if (act === 'archive') chat.archived = !chat.archived;
    if (act === 'delete') {
      if (confirm('هل تريد حذف هذه المحادثة نهائياً؟')) {
        state.chats = state.chats.filter((c) => c.id !== chatId);
        if (state.activeChatId === chatId) {
          state.activeChatId = state.chats[0]?.id || createChat(state).id;
        }
      }
    }
    saveState(state);
    refreshUI();
    return;
  }

  state.activeChatId = chatId;
  saveState(state);
  closeSidebar();
  refreshUI();
});

el.messageInput.addEventListener('input', () => {
  autoResizeTextarea();
  const chat = getActiveChat(state);
  if (chat) {
    updateChatDraft(chat, el.messageInput.value);
    saveState(state);
  }
});

el.cancelReplyBtn.addEventListener('click', () => {
  activeQuote = null;
  el.replyPreviewBar.classList.remove('visible');
});

el.sendBtn.addEventListener('click', handleSend);

async function handleSend() {
  if (isGenerating) return;
  const text = el.messageInput.value.trim();
  if (!text) return;

  const chat = getActiveChat(state);
  if (!chat) return;

  const manualMem = detectManualSaveCommand(text);
  if (manualMem) {
    addMemory(state, {
      layer: 'core',
      category: 'حفظ يدوي',
      content: manualMem,
      source: `محادثة: ${chat.title}`
    });
  }

  const userMsg = createMessage({
    role: 'user',
    content: text,
    quote: activeQuote
  });
  chat.messages.push(userMsg);

  if (chat.messages.length === 1 && chat.title === 'محادثة جديدة') {
    chat.title = text.slice(0, 34) + (text.length > 34 ? '...' : '');
  }

  chat.draft = '';
  el.messageInput.value = '';
  autoResizeTextarea();
  activeQuote = null;
  el.replyPreviewBar.classList.remove('visible');

  const aiMsg = createMessage({
    role: 'assistant',
    content: manualMem ? `✓ تم حفظ المعلومة في ذاكرة طيف بنجاح.

` : ''
  });
  chat.messages.push(aiMsg);
  saveState(state);
  refreshUI();
  scrollToBottom();

  isGenerating = true;
  el.sendBtn.disabled = true;

  try {
    const memories = retrieveRelevantMemories(state, text, chat);
    const systemPrompt = buildSystemPrompt(state, chat, memories);
    const meta = await sendChatCompletion({
      state,
      chat,
      systemPrompt,
      onChunk: (chunk) => {
        aiMsg.content += chunk;
        renderMessages(el.messagesContainer, chat);
        scrollToBottom();
      }
    });
    aiMsg.meta = meta;
    chat.updatedAt = new Date().toISOString();
  } catch (err) {
    aiMsg.content += `
⚠️ تعذر إكمال الرد: ${err.message}`;
  } finally {
    isGenerating = false;
    el.sendBtn.disabled = false;
    saveState(state);
    refreshUI();
  }
}

function scrollToBottom() {
  el.messagesContainer.scrollTop = el.messagesContainer.scrollHeight;
}

el.messagesContainer.addEventListener('scroll', () => {
  const c = el.messagesContainer;
  const maxScroll = c.scrollHeight - c.clientHeight;
  if (maxScroll <= 60) {
    el.scrollIndicator.classList.remove('visible');
    return;
  }
  const pct = Math.round((c.scrollTop / maxScroll) * 100);
  el.scrollIndicator.textContent = `${pct}%`;
  el.scrollIndicator.classList.add('visible');
});

el.messagesContainer.addEventListener('click', (e) => {
  const copyCodeBtn = e.target.closest('.copy-code-btn');
  if (copyCodeBtn) {
    const code = decodeURIComponent(copyCodeBtn.dataset.code || '');
    navigator.clipboard.writeText(code);
    copyCodeBtn.textContent = 'تم النسخ ✓';
    setTimeout(() => (copyCodeBtn.textContent = 'نسخ الكود'), 1500);
    return;
  }

  const qBox = e.target.closest('.quote-box');
  if (qBox) {
    const targetEl = document.getElementById(qBox.dataset.targetMsg);
    if (targetEl) targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }

  const btn = e.target.closest('[data-msg-action]');
  if (!btn) return;
  const chat = getActiveChat(state);
  if (!chat) return;
  const msgId = btn.dataset.msgId;
  const msg = chat.messages.find((m) => m.id === msgId);
  if (!msg) return;

  const action = btn.dataset.msgAction;
  if (action === 'copy') {
    navigator.clipboard.writeText(msg.content);
  } else if (action === 'quote') {
    activeQuote = {
      id: msg.id,
      author: msg.role === 'user' ? 'أنت' : 'طيف',
      excerpt: msg.content.slice(0, 90) + (msg.content.length > 90 ? '...' : '')
    };
    el.replyPreviewText.textContent = `اقتباس (${activeQuote.author}): ${activeQuote.excerpt}`;
    el.replyPreviewBar.classList.add('visible');
    el.messageInput.focus();
  } else if (action === 'edit') {
    const updated = prompt('تعديل الرسالة (سيتم أرشفة الردود اللاحقة وإعادة بناء السياق):', msg.content);
    if (updated && updated.trim() && updated.trim() !== msg.content) {
      const { removedCount } = editUserMessage(chat, msgId, updated.trim());
      if (removedCount > 0) {
        alert(`تم تحديث الرسالة وحفظ نسخة من ${removedCount} رسائل لاحقة في سجل التعديلات.`);
      }
      saveState(state);
      refreshUI();
    }
  } else if (action === 'branch') {
    const branched = branchFromMessage(state, chat, msgId);
    if (branched) {
      saveState(state);
      refreshUI();
    }
  } else if (action === 'delete') {
    const cascade = confirm('هل تريد حذف هذه الرسالة وما بعدها للحفاظ على تسلسل المحادثة؟
(موافق = حذفها وما بعدها | إلغاء = حذف هذه الرسالة فقط)');
    deleteMessage(chat, msgId, cascade);
    saveState(state);
    refreshUI();
  }
});

function openModal(title, renderFn) {
  el.modalTitle.textContent = title;
  el.modalBody.innerHTML = '';
  renderFn(el.modalBody);
  el.modalOverlay.classList.add('open');
}

el.modalClose.addEventListener('click', () => el.modalOverlay.classList.remove('open'));
el.modalOverlay.addEventListener('click', (e) => {
  if (e.target === el.modalOverlay) el.modalOverlay.classList.remove('open');
});

el.modelPill.addEventListener('click', () => {
  openModal('اختيار الموديل والمزود السحابي', (body) => {
    renderModelsModalContent(body, state);
    body.addEventListener('click', (e) => {
      const opt = e.target.closest('[data-select-model]');
      if (!opt) return;
      state.activeProvider = opt.dataset.selectProvider;
      state.activeModel = opt.dataset.selectModel;
      const chat = getActiveChat(state);
      if (chat) {
        chat.provider = state.activeProvider;
        chat.model = state.activeModel;
      }
      saveState(state);
      refreshUI();
      el.modalOverlay.classList.remove('open');
    });
  });
});

document.getElementById('open-memory-btn').addEventListener('click', () => {
  closeSidebar();
  openModal('ذاكرة طيف المستقلة', (body) => {
    renderMemoryModalContent(body, state);
    body.addEventListener('click', (e) => {
      if (e.target.id === 'mem-add-btn') {
        const layer = body.querySelector('#mem-layer-select').value;
        const category = body.querySelector('#mem-cat-input').value || 'عام';
        const content = body.querySelector('#mem-text-input').value;
        if (addMemory(state, { layer, category, content })) {
          saveState(state);
          renderMemoryModalContent(body, state);
        }
      }
      const delId = e.target.dataset.delMem;
      if (delId) {
        state.memories = state.memories.filter((m) => m.id !== delId);
        saveState(state);
        renderMemoryModalContent(body, state);
      }
    });
  });
});

document.getElementById('open-persona-btn').addEventListener('click', () => {
  closeSidebar();
  const labels = {
    frankness: 'الصراحة',
    detail: 'التفصيل والاختصار',
    critique: 'النقد',
    spontaneity: 'العفوية',
    flexibility: 'المرونة',
    humor: 'الفكاهة',
    initiative: 'المبادرة',
    calmness: 'الهدوء والحنان',
    boldness: 'الجرأة',
    linking: 'ربط التفاصيل'
  };
  openModal('إعدادات شخصية طيف', (body) => {
    body.innerHTML = Object.entries(labels).map(([key, label]) => `
      <div class="slider-row">
        <div class="slider-header">
          <span>${label}</span>
          <span id="val-${key}">${state.personaSliders[key]}%</span>
        </div>
        <input type="range" min="0" max="100" value="${state.personaSliders[key]}" data-slider="${key}" />
      </div>
    `).join('');

    body.addEventListener('input', (e) => {
      const k = e.target.dataset.slider;
      if (!k) return;
      state.personaSliders[k] = Number(e.target.value);
      body.querySelector(`#val-${k}`).textContent = `${e.target.value}%`;
      saveState(state);
    });
  });
});

document.getElementById('open-settings-btn').addEventListener('click', () => {
  closeSidebar();
  const themes = [
    ['black-deep', 'Black Deep (أسود عميق)'],
    ['midnight-navy', 'Midnight Navy (كحلي ليلي)'],
    ['graphite', 'Graphite (رمادي فحمي)'],
    ['purple-night', 'Purple Night (بنفسجي داكن)'],
    ['emerald-dark', 'Emerald Dark (زمردي داكن)'],
    ['light', 'Light (الوضع الفاتح)']
  ];
  openModal('الإعدادات والربط السحابي', (body) => {
    body.innerHTML = `
      <div class="form-group">
        <label>الثيمات</label>
        <div class="theme-grid">
          ${themes.map(([id, name]) => `
            <button class="theme-option ${state.theme === id ? 'active' : ''}" data-theme-id="${id}">
              <span>${name}</span>
            </button>
          `).join('')}
        </div>
      </div>
      <div class="form-group">
        <label>رابط الوسيط السحابي الآمن (Cloudflare Worker URL)</label>
        <input id="proxy-url-input" class="form-control" dir="ltr" placeholder="https://taif-proxy.yourname.workers.dev" value="${state.cloudConfig.proxyEndpoint || ''}" />
        <small style="color:var(--text-muted);font-size:11.5px;">حماية إلزامية: مفاتيح Gemini و Groq تُحفظ داخل خادم Cloudflare فقط وليس هنا.</small>
      </div>
      <div class="form-group">
        <label>النسخ الاحتياطي والبيانات</label>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button id="export-btn" class="btn-secondary">تصدير نسخة احتياطية (JSON)</button>
          <label class="btn-secondary" style="cursor:pointer;">
            استعادة نسخة
            <input id="import-file" type="file" accept=".json" style="display:none;" />
          </label>
        </div>
      </div>
    `;

    body.addEventListener('click', (e) => {
      const tBtn = e.target.closest('[data-theme-id]');
      if (tBtn) {
        state.theme = tBtn.dataset.themeId;
        applyTheme(state.theme);
        saveState(state);
        body.querySelectorAll('[data-theme-id]').forEach((b) => b.classList.toggle('active', b === tBtn));
      }
      if (e.target.id === 'export-btn') {
        exportBackup(state);
      }
    });

    body.querySelector('#proxy-url-input').addEventListener('change', (e) => {
      state.cloudConfig.proxyEndpoint = e.target.value.trim();
      saveState(state);
    });

    body.querySelector('#import-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const restored = await importBackup(file);
        state = restored;
        saveState(state);
        applyTheme(state.theme);
        refreshUI();
        alert('تمت استعادة النسخة الاحتياطية بنجاح.');
      } catch (err) {
        alert(err.message);
      }
    });
  });
});

document.getElementById('open-account-btn').addEventListener('click', () => {
  closeSidebar();
  openModal('الحساب والمزامنة السحابية', (body) => {
    body.innerHTML = `
      <div class="form-group">
        <label>البريد الإلكتروني للحساب الشخصي</label>
        <input id="acc-email" class="form-control" dir="ltr" value="${state.account.email}" />
      </div>
      <div class="form-group">
        <label>رابط مشروع Supabase (اختياري للمزامنة بين الأجهزة)</label>
        <input id="sb-url" class="form-control" dir="ltr" placeholder="https://xxxx.supabase.co" value="${state.cloudConfig.supabaseUrl || ''}" />
      </div>
      <div class="form-group">
        <label>مفتاح Supabase العام (Anon Public Key)</label>
        <input id="sb-key" class="form-control" dir="ltr" placeholder="eyJhbGci..." value="${state.cloudConfig.supabaseAnonKey || ''}" />
      </div>
      <button id="save-acc-btn" class="btn-primary">حفظ إعدادات الحساب</button>
    `;
    body.querySelector('#save-acc-btn').addEventListener('click', () => {
      state.account.email = body.querySelector('#acc-email').value.trim();
      state.cloudConfig.supabaseUrl = body.querySelector('#sb-url').value.trim();
      state.cloudConfig.supabaseAnonKey = body.querySelector('#sb-key').value.trim();
      saveState(state);
      alert('تم حفظ بيانات الحساب.');
      el.modalOverlay.classList.remove('open');
    });
  });
});

init();
