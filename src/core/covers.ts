/** Game art used as posters, one file per volume id and size; see the README beside the pictures. */
const files = import.meta.glob<string>('../assets/covers/**/*.webp', { eager: true, query: '?url', import: 'default' });

/** `large` is for the poster on stage; the shelf shows many at once and takes the small ones. */
export const coverOf = (volumeId: string, large = false): string | undefined =>
  files[`../assets/covers/${large ? '' : 'small/'}${volumeId}.webp`];
