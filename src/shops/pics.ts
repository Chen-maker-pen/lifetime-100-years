// Pictures of the things that are bought and carried, made with tools/ui-art.

/** The picture of a thing, by its id; nothing shows while there is none. */
export function pic(id: string, cls = 'pic') {
  const i = document.createElement('img');
  i.className = cls;
  i.alt = '';
  i.decoding = 'async';
  i.draggable = false;
  i.addEventListener('error', () => i.remove());
  i.src = `/ui/items/${id}.webp`;
  return i;
}
/** What is grown goes by its crop; two of those share a name with something from a shop. */
export const cropPic = (id: string) => ({ corn: 'cornCrop', sunflower: 'sunflowerCrop', rice: 'paddy', lime: 'limes' } as Record<string, string>)[id] ?? id;
