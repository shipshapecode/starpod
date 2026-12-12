import { guests, hosts } from '../../feed/episodes';

/**
 * Guests (and hosts) who appear on episodes. `img` is a filename inside
 * src/img/people/; omit it to show the placeholder avatar.
 */
const photos: Record<string, string> = {
  [hosts.ada.id]: 'ada-host.webp',
  [hosts.grace.id]: 'grace-byte.jpg',
  [guests.casey.id]: 'casey-archer.jpg'
};

export const people = [...Object.values(hosts), ...Object.values(guests)].map(
  ({ id, name }) => ({ id, name, img: photos[id] })
);

export default people;
