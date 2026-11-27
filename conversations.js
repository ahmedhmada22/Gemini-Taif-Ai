export function createChat(state, options = {}) {
  const id = 'chat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  const now = new Date().toISOString();
  const chat = {
    id,
    title: options.title || 'محادثة جديدة',
    createdAt: now,
    updatedAt: now,
    pinned: false,
    archived: false,
    workspace: options.workspace || 'عام',
    provider: state.activeProvider,
    model: state.activeModel,
    personaId: options.personaId || 'default',
    memoryEnabled: true,
    draft: '',
    scrollPosition: 0,
    roleplay: {
      active: false,
      storyClock: 'اليوم 1 - 08:00 صباحاً',
      eventsLog: [],
      checkpoints: []
    },
    messages: options.messages ? structuredClone(options.messages) : []
  };
  state.chats.unshift(chat);
  state.activeChatId = id;
  return chat;
}

export function getActiveChat(state) {
  return state.chats.find((c) => c.id === state.activeChatId) || null;
}

export function updateChatDraft(chat, text) {
  if (!chat) return;
  chat.draft = text;
}

export function branchFromMessage(state, sourceChat, messageId) {
  const idx = sourceChat.messages.findIndex((m) => m.id === messageId);
  if (idx === -1) return null;
  const sliced = sourceChat.messages.slice(0, idx + 1);
  return createChat(state, {
    title: `فرع: ${sourceChat.title}`,
    workspace: sourceChat.workspace,
    personaId: sourceChat.personaId,
    messages: sliced
  });
}
