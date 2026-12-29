import { Router } from 'express';
import { audioAsset, songDirectory } from '../models/song-library.ts';
import {
  getSongs,
  libraryResponse,
  playAudio,
  uploadSong,
} from '../controllers/library.ts';
import { json } from '../helpers/http.ts';
import type { RoomNetwork } from '../controllers/rooms.ts';
import type { HostAccess } from '../middlewares/access.ts';
import { notFound } from '../middlewares/http.ts';

export function createLibraryRoutes(
  { protocol, publicOrigin }: RoomNetwork,
  { requireHost }: HostAccess,
  maxUpload: number,
) {
  const routes = Router({ caseSensitive: true, strict: true });

  routes.use(
    '/api/library',
    requireHost('Фонотека доступна с компьютера ведущего.'),
  );
  routes.get(
    '/api/library',
    libraryResponse((_request, response) => getSongs(response, maxUpload)),
  );
  routes.post(
    '/api/library',
    (request, response, next) => {
      const origin = publicOrigin ?? `${protocol}://${request.headers.host}`;
      if (request.headers.origin === origin) {
        return next();
      }
      return json(response, 403, {
        error: 'Откройте форму загрузки из фонотеки.',
      });
    },
    libraryResponse((request, response) =>
      uploadSong(request, response, maxUpload),
    ),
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
      ) {
        return next();
      }
      return playAudio(request, response, songId, assetId);
    }),
  );
  routes.use('/api/library', notFound);
  return routes;
}
