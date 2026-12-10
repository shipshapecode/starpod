import { SearchIcon } from './icons';
import { loadNotesSearch } from './notes-search';
import { loadPaletteEpisodes } from './palette-episodes';
import { isSearchOpen } from './state';

type Props = { variant?: 'rail' | 'tab' };

// Every trigger is marked so the palette can grow out of whichever is on
// screen, and return to it. Pointing at one or focusing it fetches the
// palette's episodes and its show-notes search, so they are usually there
// by the time it opens.
const prefetch = () => {
  void loadPaletteEpisodes().catch(() => {});
  void loadNotesSearch();
};

export default function SearchButton({ variant = 'rail' }: Props) {
  if (variant === 'tab') {
    return (
      <button
        aria-label="Search episodes"
        data-search-trigger
        onClick={() => (isSearchOpen.value = true)}
        onFocus={prefetch}
        onPointerEnter={prefetch}
        type="button"
      >
        <SearchIcon />
        <span>Search</span>
      </button>
    );
  }

  return (
    <button
      aria-label="Search episodes (⌘K)"
      class="search-trigger halo flex w-full cursor-pointer items-center gap-[0.6rem] rounded-full border border-line bg-ground px-3 py-[0.6rem] text-md text-muted transition-[color] duration-200 ease-out hover:text-text"
      data-search-trigger
      onClick={() => (isSearchOpen.value = true)}
      onFocus={prefetch}
      onPointerEnter={prefetch}
      type="button"
    >
      <SearchIcon size={18} />
      <span>Search episodes</span>
      <kbd class="ml-auto rounded-[6px] border border-line px-[0.4rem] py-[0.1rem] [font-family:inherit] text-xs">⌘K</kbd>
    </button>
  );
}
