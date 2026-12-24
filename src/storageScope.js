// All GitHub Pages projects of the same user share localStorage and IndexedDB.
// Keep the original localhost keys for existing development saves.
export const STORAGE_PREFIX = import.meta.env?.BASE_URL === '/arcanum-ru/' ? 'arcanum-ru:' : '';
