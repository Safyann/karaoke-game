import { Router } from 'express';
import { audioAsset, songDirectory } from '../models/song-library.ts';
import {
  getSongs,
  libraryResponse,
  playAudio,
  uploadSong,
} from '../controllers/library.ts';
import { json } from '../helpers/http.ts';
import { requireHost } from '../middlewares/access.ts';
import { notFound } from '../middlewares/http.ts';

export function createLibraryRoutes(protocol: 'http' | 'https') {
  const routes = Router({ caseSensitive: true, strict: true });

  routes.use(
    '/api/library',
    requireHost('Фонотека доступна с компьютера ведущего.'),
  );
  routes.get('/api/library', libraryResponse(getSongs));
  routes.post(
    '/api/library',
    (request, response, next) => {
      if (request.headers.origin === `${protocol}://${request.headers.host}`)
        return next();
      return json(response, 403, {
        error: 'Откройте форму загрузки из фонотеки.',
      });
    },
    libraryResponse(uploadSong),
  );
  routes.get(
    '/api/library/:songId/:assetId',
    libraryResponse((request, response, next) => {
      const { songId, assetId } = request.params;
      if (
        typeof songId !== 'string' ||
        typeof assetId !== 'string' ||
        !songDirectory.test(songId) ||
        !audioAsset.test(assetId)
      )
        return next();
      return playAudio(request, response, songId, assetId);
    }),
  );
  routes.use('/api/library', notFound);
  return routes;
}
