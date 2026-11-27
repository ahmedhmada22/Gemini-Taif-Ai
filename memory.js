export const MEMORY_LAYERS = {
  core: 'الذاكرة الأساسية',
  contextual: 'ذاكرة المشاريع والسياق',
  character: 'ذاكرة الشخصيات الخيالية',
  temporary: 'الذاكرة المؤقتة'
};

export function addMemory(state, { layer = 'core', category = 'عام', content, confidence = 'confirmed', source = 'حفظ يدوي' }) {
  const trimmed = content.trim();
  if (!trimmed) return null;

  const duplicate = state.memories.find((m) => m.content === trimmed && m.layer === layer);
  if (duplicate) return duplicate;

  const item = {
    id: 'mem_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
    layer,
    category,
    content: trimmed,
    confidence,
    source,
    createdAt: new Date().toISOString()
  };
  state.memories.unshift(item);
  return item;
}

export function detectManualSaveCommand(text) {
  const triggers = [
    /^احفظ المعلومة دي[:\s-]*/i,
    /^افتكر القرار ده[:\s-]*/i,
    /^اربط المعلومة بالمشروع[:\s-]*/i,
    /^احفظ الشخصية دي[:\s-]*/i,
    /^احفظ النقطة دي[:\s-]*/i,
    /^احفظ[:\s-]+/i
  ];
  for (const regex of triggers) {
    if (regex.test(text.trim())) {
      return text.trim().replace(regex, '').trim();
    }
  }
  return null;
}

export function retrieveRelevantMemories(state, query, chat) {
  if (!chat || !chat.memoryEnabled) return [];
  const isRoleplay = chat.roleplay?.active;
  return state.memories.filter((m) => {
    if (!isRoleplay && m.layer === 'character') return false;
    return true;
  }).slice(0, 8);
}
