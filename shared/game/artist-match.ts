export const artistMatchSize = 3;

export interface ArtistPair {
  title: string;
  artist: string;
}

export interface ArtistMatchBoard {
  titles: readonly string[];
  artists: readonly string[];
}
