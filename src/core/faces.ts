import type { Lang, ParsedChapter } from './types';

/** Speaker → picture in `public/faces/`. `usual` holds in every volume; `volumes` lists what differs there
    ('' = no picture), with "name@episode" where only one episode does. */
interface FaceTable {
  usual: Record<string, string>;
  volumes: Record<string, Record<string, string>>;
}

const tables = import.meta.glob<FaceTable>('../data/faces/*.json', { import: 'default' });

/** Without its table a volume is read as before, with names alone. */
export const loadFaces = (lang: Lang): Promise<FaceTable | null> =>
  tables[`../data/faces/${lang}.json`]().catch(() => null);

/** Note with every line which head stands before the name. */
export function addFaces(doc: ParsedChapter, volumeId: string, table: FaceTable | null): void {
  if (!table) return;
  const here = table.volumes[volumeId] ?? {};
  for (const episode of doc.episodes) {
    for (const block of [episode, ...episode.trails].flatMap((part) => part.blocks)) {
      if (block.type !== 'dialogue') continue;
      block.face = here[`${block.speaker}@${episode.id}`] ?? here[block.speaker] ?? table.usual[block.speaker];
    }
  }
}

export const faceUrl = (face: string): string => new URL(`faces/${face}.webp`, document.baseURI).href;
