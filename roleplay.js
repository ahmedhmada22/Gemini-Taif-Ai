export function createCheckpoint(chat, label) {
  if (!chat) return null;
  const cp = {
    id: 'cp_' + Date.now(),
    label: label || `نقطة رجوع (${chat.roleplay.storyClock})`,
    storyClock: chat.roleplay.storyClock,
    messageCount: chat.messages.length,
    createdAt: new Date().toISOString()
  };
  chat.roleplay.checkpoints.unshift(cp);
  return cp;
}

export function restoreCheckpoint(chat, checkpointId) {
  const cp = chat.roleplay.checkpoints.find((c) => c.id === checkpointId);
  if (!cp) return false;
  chat.messages = chat.messages.slice(0, cp.messageCount);
  chat.roleplay.storyClock = cp.storyClock;
  return true;
}
