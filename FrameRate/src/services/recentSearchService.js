import AsyncStorage from '@react-native-async-storage/async-storage';

const MAX_ITEMS = 10;
const keyFor = (uid) => `@framerate:recent_searches:${uid || 'guest'}`;

export async function getRecentSearches(uid) {
  try {
    const raw = await AsyncStorage.getItem(keyFor(uid));
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

async function persist(uid, list) {
  try {
    await AsyncStorage.setItem(keyFor(uid), JSON.stringify(list));
  } catch {
  }
  return list;
}

export async function addRecentSearch(uid, term, current) {
  const clean = term.trim();
  if (!clean) return current;
  const next = [clean, ...current.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_ITEMS);
  return persist(uid, next);
}

export function removeRecentSearch(uid, term, current) {
  return persist(uid, current.filter((t) => t !== term));
}

export function clearRecentSearches(uid) {
  return persist(uid, []);
}