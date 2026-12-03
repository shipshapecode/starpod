import { isSearchOpen, islandAt, islandBack } from './state';

// ⌘K (Ctrl+K) opens and closes the palette. It listens from the first
// script, not from the palette's island, which hydrates once the page is
// idle: pressed before then, the palette opens as it hydrates.
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.key !== 'k') {
    return;
  }
  e.preventDefault();
  // The now-playing card is a modal that leaves the rest of the page inert:
  // the shortcut closes it first (the island's own way home, loaded lazily
  // so this doesn't carry the player), then opens the palette at once, not
  // on the next frame: with the card flying home that frame can be seconds
  // away in a slow WebKit. The island lifts inert only once it has landed,
  // but a modal <dialog> escapes its ancestors' inert, so the palette takes
  // typing at once.
  if (!isSearchOpen.value && islandAt.value === 'card') {
    void import('./media/Island').then(({ go }) => {
      go(islandBack.value);
      isSearchOpen.value = true;
    });
    return;
  }
  isSearchOpen.value = !isSearchOpen.value;
});
