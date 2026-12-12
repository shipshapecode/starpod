import { guests, hosts, ORIGINS } from '../../feed/episodes';

/**
 * Guests (and hosts) who appear on episodes. `img` is a filename inside
 * src/img/people/ or an image URL; omit it to show the placeholder avatar.
 */
const photos: Record<string, string> = {
  [hosts.ada.id]: 'ada-host.webp',
  [hosts.grace.id]: 'grace-byte.jpg',
  [guests.casey.id]: 'casey-archer.jpg',
  // An SVG URL, which Astro can't convert: it is used as it is.
  [guests.devon.id]: `${ORIGINS.art}/devon-ray.svg`
};

export const people = [...Object.values(hosts), ...Object.values(guests)].map(
  ({ id, name }) => ({ id, name, img: photos[id] })
);

export default people;
