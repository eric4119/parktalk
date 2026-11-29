/* Browser-local messaging for the demo accounts. Never stores a password or session. */
(() => {
  const KEY = 'parktalk-messages-v1';
  const read = () => { try { const value = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(value) ? value : []; } catch { return []; } };
  const save = threads => localStorage.setItem(KEY, JSON.stringify(threads));
  const accountName = id => {
    try { return window.ParkProfiles?.get(id)?.name || JSON.parse(localStorage.getItem('parktalk-demo-accounts-v2') || '{}')[id]?.name || (id === 'guest-demo' ? '시연 캐스트' : '사용자'); }
    catch { return '사용자'; }
  };
  const pairKey = (a, b) => [a, b].sort().join('::');
  function open(fromId, toId, toName, subject = '') {
    if (!fromId || !toId || fromId === toId) return null;
    const threads = read();
    let thread = threads.find(t => t.pair === pairKey(fromId, toId));
    if (!thread) {
      thread = { id: crypto.randomUUID(), pair: pairKey(fromId, toId), participants: [{ id: fromId, name: accountName(fromId) }, { id: toId, name: toName || accountName(toId) }], subject, messages: [], updatedAt: Date.now() };
      threads.unshift(thread);
      save(threads);
    }
    return thread.id;
  }
  function thread(me, id) {
    const t = read().find(t => t.id === id && t.participants?.some(p => p.id === me));
    if (!t) return null;
    const other = t.participants.find(p => p.id !== me);
    return { ...t, otherId: other.id, otherName: accountName(other.id) || other.name };
  }
  function list(me) {
    return read().filter(t => t.participants?.some(p => p.id === me)).map(t => {
      const other = t.participants.find(p => p.id !== me);
      return { ...t, otherId: other.id, otherName: accountName(other.id) || other.name, lastText: t.messages.at(-1)?.text || '' };
    }).sort((a,b) => b.updatedAt - a.updatedAt);
  }
  function send(id, senderId, text) {
    const threads = read();
    const t = threads.find(t => t.id === id && t.participants?.some(p => p.id === senderId));
    if (!t || !text.trim()) return false;
    t.messages.push({ id: crypto.randomUUID(), senderId, text: text.trim().slice(0,500), at: Date.now() });
    t.updatedAt = Date.now();
    save(threads);
    return true;
  }
  window.ParkMessages = { open, thread, list, send };
})();
