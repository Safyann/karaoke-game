import type { Request, RequestHandler, Response } from 'express';
import {
  LibraryError,
  listSongs,
  readUpload,
  saveSong,
  streamAudio,
} from '../models/song-library.ts';
import { json } from '../helpers/http.ts';

export async function getSongs(response: Response, maxUpload: number) {
  response.setHeader('X-Max-Song-Upload-Bytes', maxUpload);
  return json(response, 200, await listSongs());
}

export async function uploadSong(
  request: Request,
  response: Response,
  maxUpload: number,
) {
  return json(
    response,
    201,
    await saveSong(await readUpload(request, maxUpload)),
  );
}

export function playAudio(
  request: Request,
  response: Response,
  songId: string,
  assetId: string,
) {
  return streamAudio(request, response, songId, assetId);
}

export function libraryResponse(controller: RequestHandler): RequestHandler {
  return async (request, response, next) => {
    try {
      await controller(request, response, next);
    } catch (error) {
      if (error instanceof LibraryError) {
        return json(response, error.status, { error: error.message });
      }
      throw error;
    }
  };
}
