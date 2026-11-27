export const PROVIDERS = {
  gemini: {
    name: 'Google Gemini',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro']
  },
  groq: {
    name: 'Groq Cloud',
    models: ['llama-3.3-70b-versatile', 'gemma2-9b-it']
  },
  openrouter: {
    name: 'OpenRouter (Free Tier)',
    models: ['meta-llama/llama-3.3-70b-instruct:free', 'google/gemma-3-27b-it:free']
  }
};

export async function sendChatCompletion({ state, chat, systemPrompt, onChunk }) {
  const endpoint = state.cloudConfig?.proxyEndpoint?.trim();
  const startTime = performance.now();

  if (!endpoint) {
    const notice = [
      '⚠️ **تنبيه الاتصال السحابي (وضع المعاينة المحلية للواجهة):**',
      'لم يتم ربط رابط الوسيط السحابي الآمن (Cloudflare Worker Endpoint) بعد في الإعدادات.',
      'تطبيقاً لقواعد الأمان وحماية مفاتيح API، لا يتم تخزين أي مفاتيح داخل ملفات الواجهة.',
      '',
      '**الخطوة المطلوبة لتفعيل الردود الحقيقية:**',
      '1. افتح **الإعدادات ← الربط السحابي**.',
      '2. أضف رابط الوسيط السحابي (Worker URL) المربوط بمفاتيح Gemini أو Groq المجانية.',
      '',
      `*(المزود المحدد حالياً: ${PROVIDERS[state.activeProvider]?.name || state.activeProvider} — الموديل: ${state.activeModel})*`
    ].join('
');

    for (const word of notice.split(' ')) {
      await new Promise((r) => setTimeout(r, 18));
      onChunk(word + ' ');
    }

    return {
      provider: state.activeProvider,
      model: state.activeModel,
      latencyMs: Math.round(performance.now() - startTime),
      switched: false,
      isPreviewNotice: true
    };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      provider: state.activeProvider,
      model: state.activeModel,
      systemPrompt,
      messages: chat.messages.slice(-20).map((m) => ({
        role: m.role,
        content: m.content
      }))
    })
  });

  if (!response.ok) {
    throw new Error(`خطأ من الوسيط السحابي (${response.status})`);
  }

  const data = await response.json();
  const replyText = data.reply || '';
  onChunk(replyText);

  return {
    provider: data.provider || state.activeProvider,
    model: data.model || state.activeModel,
    latencyMs: Math.round(performance.now() - startTime),
    switched: Boolean(data.switched),
    switchReason: data.switchReason || ''
  };
}
