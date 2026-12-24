// All GitHub Pages projects of the same user share localStorage and IndexedDB.
// Keep the old arcanum-ru: keys so renaming the project does not orphan existing saves.
export const STORAGE_PREFIX = import.meta.env?.BASE_URL === '/arcanum-fork/' ? 'arcanum-ru:' : '';
