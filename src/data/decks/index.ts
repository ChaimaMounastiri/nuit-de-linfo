import numeriqueResponsable from './numeriqueResponsable.json';
import oceanClimat from './oceanClimat.json';
import cultureScience from './cultureScience.json';
import type { DeckPack } from '../../cgi-casino/types';

export const BUILTIN_PACKS: DeckPack[] = [
  numeriqueResponsable as DeckPack,
  oceanClimat as DeckPack,
  cultureScience as DeckPack,
];
