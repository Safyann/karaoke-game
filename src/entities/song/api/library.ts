import { request } from '../../../shared/api/request';
import { encodeSongUpload } from '../../../../shared/game/song-upload';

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
export async function saveSong(form: FormData, maxUpload: number) {
  return request<Song>('/api/library', await encodeSongUpload(form, maxUpload));
}
export const audioUrl = (songId: string, assetId: string) =>
  `/api/library/${songId}/${assetId}`;
