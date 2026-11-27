const STORAGE_KEY = 'taif_ai_state_v1';

const defaultState = {
  theme: 'black-deep',
  fontSize: 15,
  adultMode: false,
  autoMemory: true,
  activeChatId: null,
  activeProvider: 'gemini',
  activeModel: 'gemini-2.5-flash',
  cloudConfig: {
    supabaseUrl: '',
    supabaseAnonKey: '',
    proxyEndpoint: ''
  },
  account: {
    email: 'personal@taif.local',
    syncedAt: null
  },
  personaSliders: {
    frankness: 80,
    detail: 60,
    critique: 75,
    spontaneity: 65,
    flexibility: 70,
    humor: 45,
    initiative: 75,
    calmness: 70,
    boldness: 60,
    linking: 85
  },
  customPersonas: [],
  memories: [
    {
      id: 'mem_init_1',
      layer: 'core',
      category: 'الهوية',
      content: 'المساعد اسمه طيف (TAIF Ai)، يتحدث بالعامية المصرية الطبيعية، صريح ومنطقي ولا يختلق معلومات.',
      confidence: 'confirmed',
      source: 'إعدادات النظام الأساسية',
      createdAt: new Date().toISOString()
    }
  ],
  chats: []
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(defaultState);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(defaultState),
      ...parsed,
      personaSliders: { ...defaultState.personaSliders, ...(parsed.personaSliders || {}) },
      cloudConfig: { ...defaultState.cloudConfig, ...(parsed.cloudConfig || {}) },
      account: { ...defaultState.account, ...(parsed.account || {}) }
    };
  } catch (e) {
    console.error('Failed to load state:', e);
    return structuredClone(defaultState);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    console.error('Failed to save state:', e);
  }
}

export function exportBackup(state) {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `TAIF-Ai-Backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function importBackup(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.chats)) {
          reject(new Error('ملف النسخة الاحتياطية غير صالح.'));
          return;
        }
        resolve(data);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}
