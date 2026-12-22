// Всё хранится только в браузере человека. localStorage может быть закрыт, поэтому ошибки глотаем.
export const store = {
  get(k: string) {
    try {
      return localStorage.getItem(k) ?? "";
    } catch {
      return "";
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {}
  },
};

export function readJson<T>(k: string): T | null {
  try {
    return JSON.parse(store.get(k)) as T;
  } catch {
    return null;
  }
}
