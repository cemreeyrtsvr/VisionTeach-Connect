// Persistent client state that must survive reloads. Keys match the old vanilla client so a
// logged-in user stays logged in after the switch.
const get = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const set = (k: string, v: string) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch { /* private mode */ } };

export const store = {
  get token() { return get('tok'); },
  set token(v: string) { set('tok', v); },
  /** Parent's selected child id (sent as X-Student). */
  get child() { return get('child'); },
  set child(v: string) { set('child', v); },
};
