import { request } from '../../../shared/api/request';

export interface SongAsset {
  id: string;
  kind: 'track' | 'excerpt' | 'backing' | 'vocal';
  name: string;
  type: string;
}

export interface Song {
  id: string;
  title: string;
  artist: string;
  lyrics: string;
  assets: SongAsset[];
}

export const loadSongs = (signal: AbortSignal) =>
  request<Song[]>('/api/library', { signal });
export const saveSong = (form: FormData) =>
  request<Song>('/api/library', { body: form });
export const audioUrl = (songId: string, assetId: string) =>
  `/api/library/${songId}/${assetId}`;
