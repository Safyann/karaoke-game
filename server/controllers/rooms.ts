import { maxCreativeLineLength } from '../../shared/game/creative-line.ts';
import type { Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';
import QRCode from 'qrcode';
import {
  maxReorderAnswerLength,
  maxSungAnswerLength,
} from '../../shared/game/game-limits.ts';
import {
  maxSongPairAnswerLength,
  maxSongTitleLength,
} from '../../shared/game/song-clip.ts';
import { timelineSize } from '../../shared/game/song-timeline.ts';
import { usesLivePerformer } from '../../shared/game/question-kind.ts';
import { roomInviteUrl } from '../../shared/game/room-invite.ts';
import { describePresets } from '../models/game-themes.ts';
import { maxRoomPlayers, teamForPosition } from '../../shared/game/teams.ts';
import { planTeamTurns } from '../services/team-turns.ts';
import {
  listCustomGames,
  listGameOptions,
  loadPresets,
  readGame,
} from '../models/game-library.ts';
import { json, readJson } from '../helpers/http.ts';
import type { HostAccess } from '../middlewares/access.ts';
import {
  playerView,
  removePlayer,
  roomView,
  setRoomTeamCount,
  setRoomTheme,
} from '../models/room.ts';
import type { Room, RoomState } from '../models/room.ts';

export interface RoomNetwork {
  protocol: 'http' | 'https';
  networkAddresses: { name: string; address: string }[];
  preferredAddress?: { name: string; address: string };
  publicOrigin?: string;
  listeningPort: () => number;
}

export async function joinRoom(
  request: IncomingMessage,
  response: ServerResponse,
  room: Room,
) {
  let data;
  try {
    data = await readJson(request);
  } catch {
    return json(response, 400, { error: 'Проверь имя и попробуй снова.' });
  }
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (
    !name ||
    name.length > 24 ||
    /\p{Cc}/u.test(name) ||
    typeof data.playerId !== 'string' ||
    !/^[a-f0-9]{32}$/.test(data.playerId)
  ) {
    return json(response, 400, {
      error: 'Введи имя длиной от 1 до 24 символов.',
    });
  }
  const existingPlayer = room.players.get(data.playerId);
  if (existingPlayer) {
    return json(response, 200, { player: existingPlayer });
  }
  if (room.players.size >= maxRoomPlayers) {
    return json(response, 409, { error: 'Комната заполнена.' });
  }
  const taken = new Set([...room.players.values()].map(({ number }) => number));
  let number = 1;
  while (taken.has(number)) {
    number += 1;
  }
  const player = {
    number,
    name,
    score: 0,
    ...(room.teamCount && { team: teamForPosition(number, room.teamCount) }),
  };
  room.players.set(data.playerId, player);
  return json(response, 201, { player });
}

export function createRoomController(
  roomState: RoomState,
  {
    protocol,
    networkAddresses,
    preferredAddress,
    publicOrigin,
    listeningPort,
  }: RoomNetwork,
  { isHost }: HostAccess,
) {
  async function getHost(_request: Request, response: Response) {
    const room = roomState.current();
    const games = await listCustomGames();
    const presets = await loadPresets(games);
    return json(response, 200, {
      room: room ? roomView(room) : null,
      networkAddresses: publicOrigin ? [] : networkAddresses,
      preferredAddress: publicOrigin ? undefined : preferredAddress?.address,
      publicOrigin,
      port: listeningPort(),
      protocol,
      themes: listGameOptions(presets, games),
      presets: describePresets(presets),
    });
  }

  async function openRoom(request: Request, response: Response) {
    if (request.headers['content-type'] !== 'application/json') {
      return roomNotFound(response);
    }
    let data;
    try {
      data = await readJson(request);
    } catch {
      return json(response, 400, { error: 'Не удалось создать комнату.' });
    }
    let room = roomState.current();
    if (!room) {
      const presets = await loadPresets();
      const theme =
        data.presetId === undefined
          ? presets[0]
          : typeof data.presetId === 'string'
            ? presets.find(({ id }) => id === data.presetId)
            : undefined;
      if (!theme) {
        return json(response, 404, { error: 'Готовый сценарий не найден.' });
      }
      room = roomState.open(theme);
    }
    return json(response, 200, roomView(room));
  }

  function closeRoom(request: Request, response: Response) {
    if (request.headers['content-type'] !== 'application/json') {
      return roomNotFound(response);
    }
    roomState.close();
    return json(response, 200, { ok: true });
  }

  function getRoom(request: Request, response: Response, currentRoom: Room) {
    if (request.query.view === 'host') {
      return json(response, 200, roomView(currentRoom));
    }
    const playerId = request.get('x-player-id');
    const player = playerId ? currentRoom.players.get(playerId) : undefined;
    if (playerId && player) {
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    if (playerId) {
      return json(response, 403, { error: 'Войдите в комнату снова.' });
    }
    return json(
      response,
      200,
      isHost(request) ? roomView(currentRoom) : { code: currentRoom.code },
    );
  }

  async function getQr(
    request: Request,
    response: Response,
    currentRoom: Room,
  ) {
    let origin = publicOrigin;
    if (!origin) {
      const { address } = request.query;
      if (!networkAddresses.some((network) => network.address === address)) {
        return json(response, 400, {
          error: 'Выбери сетевой адрес компьютера.',
        });
      }
      origin = `${protocol}://${address}:${listeningPort()}`;
    }
    const image = await QRCode.toBuffer(
      roomInviteUrl(origin, currentRoom.code),
      {
        width: 512,
        margin: 4,
        errorCorrectionLevel: 'M',
      },
    );
    response.writeHead(200, { 'Content-Type': 'image/png' });
    return response.end(image);
  }

  return { getHost, openRoom, closeRoom, getRoom, getQr };
}

export function roomNotFound(response: Response) {
  return json(response, 404, {
    error: 'Комната не найдена. Проверь код на общем экране.',
  });
}

type RoundAction =
  | 'advance'
  | 'karaoke-transcript'
  | 'finish'
  | 'answer'
  | 'volume'
  | 'theme'
  | 'mode'
  | 'remove-player'
  | 'play-audio'
  | 'skip-audio'
  | 'score-performance'
  | 'review-blitz'
  | 'judge';

export function roundAction(action: RoundAction, { canManage }: HostAccess) {
  return async (request: Request, response: Response, currentRoom: Room) => {
    const playerId = request.get('x-player-id');
    const player = playerId ? currentRoom.players.get(playerId) : undefined;
    const playerAction = action === 'answer' || action === 'volume';
    if (playerAction ? !player : !canManage(request)) {
      return json(response, 403, { error: 'Действие недоступно.' });
    }
    let data;
    try {
      data = await readJson(request);
    } catch {
      return json(response, 400, { error: 'Попробуйте ещё раз.' });
    }
    if (action === 'mode') {
      const { teamCount } = data;
      if (
        typeof teamCount !== 'number' ||
        !Number.isInteger(teamCount) ||
        teamCount < 0 ||
        teamCount > maxRoomPlayers
      ) {
        return json(response, 400, {
          error: 'Укажите число команд в пределах размера комнаты.',
        });
      }
      if (currentRoom.round.view().phase !== 'waiting') {
        return json(response, 409, {
          error: 'Режим выбирается перед началом игры.',
        });
      }
      if (currentRoom.teamCount !== teamCount) {
        setRoomTeamCount(currentRoom, teamCount);
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'theme') {
      const theme =
        typeof data.themeId === 'string'
          ? ((await loadPresets()).find(({ id }) => id === data.themeId) ??
            (await readGame(data.themeId)))
          : undefined;
      if (!theme) {
        return json(response, 400, { error: 'Эта игра недоступна.' });
      }
      const { phase } = currentRoom.round.view();
      if (phase !== 'waiting' && phase !== 'finished') {
        return json(response, 409, {
          error: 'Завершите раунд перед сменой игры.',
        });
      }
      if (theme.id !== currentRoom.theme.id || phase === 'finished') {
        setRoomTheme(currentRoom, theme);
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'remove-player') {
      const error =
        typeof data.number === 'number'
          ? removePlayer(currentRoom, data.number)
          : 'Игрок не найден.';
      return error
        ? json(response, 409, { error })
        : json(response, 200, roomView(currentRoom));
    }
    if (data.roundId !== currentRoom.round.id) {
      return json(response, 409, { error: 'Игра уже изменилась.' });
    }
    if (action === 'karaoke-transcript') {
      const { question, transcript, attempt } = data;
      if (
        typeof question !== 'number' ||
        (attempt !== undefined &&
          (typeof attempt !== 'number' ||
            !Number.isInteger(attempt) ||
            attempt < 1)) ||
        typeof transcript !== 'string' ||
        !transcript.trim() ||
        transcript.length > 500
      ) {
        return json(response, 400, {
          error: 'Не удалось прочитать распознанный текст.',
        });
      }
      const accepted = currentRoom.round.submitKaraokeTranscript(
        question,
        transcript,
        typeof attempt === 'number' ? attempt : undefined,
      );
      return json(response, 200, { accepted });
    }
    if (action === 'finish') {
      const { scope, question } = data;
      if (
        (scope !== 'round' && scope !== 'game') ||
        typeof question !== 'number'
      ) {
        return json(response, 400, { error: 'Укажите раунд или игру.' });
      }
      if (!currentRoom.round.finish(scope, question)) {
        return json(response, 409, { error: 'Игра уже изменилась.' });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'volume') {
      if (
        !playerId ||
        typeof data.question !== 'number' ||
        typeof data.level !== 'number' ||
        !Number.isFinite(data.level) ||
        data.level < 0 ||
        data.level > 1
      ) {
        return json(response, 400, {
          error: 'Не удалось прочитать уровень громкости.',
        });
      }
      return json(response, 200, {
        accepted: currentRoom.round.sampleVolume(
          playerId,
          data.question,
          data.level,
        ),
      });
    }
    if (action === 'play-audio' || action === 'skip-audio') {
      if (action === 'play-audio' && data.restartAttempt !== undefined) {
        if (
          typeof data.question !== 'number' ||
          typeof data.restartAttempt !== 'number' ||
          !currentRoom.round.restartKaraoke(data.question, data.restartAttempt)
        ) {
          return json(response, 409, {
            error: 'Это аудиозадание уже изменилось.',
          });
        }
        return json(response, 200, roomView(currentRoom));
      }
      const handled =
        typeof data.question === 'number' &&
        (action === 'play-audio'
          ? currentRoom.round.startAudio(
              data.question,
              typeof data.step === 'number' ? data.step : undefined,
            )
          : currentRoom.round.skipAudio(
              data.question,
              typeof data.step === 'number' ? data.step : undefined,
            ));
      if (!handled) {
        return json(response, 409, { error: 'Это аудиозадание уже закрыто.' });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'review-blitz') {
      if (
        typeof data.question !== 'number' ||
        typeof data.responseId !== 'number' ||
        typeof data.accepted !== 'boolean' ||
        !currentRoom.round.reviewBlitz(
          data.question,
          data.responseId,
          data.accepted,
        )
      ) {
        return json(response, 409, {
          error: 'Этот ответ недоступен для проверки.',
        });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'score-performance') {
      if (
        typeof data.question !== 'number' ||
        typeof data.awarded !== 'boolean' ||
        !currentRoom.round.scorePerformance(data.question, data.awarded)
      ) {
        return json(response, 409, {
          error: 'Выступление уже оценено или ещё идёт.',
        });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'judge') {
      const { answerFor, counted } = data;
      if (
        typeof answerFor !== 'number' ||
        typeof data.question !== 'number' ||
        typeof counted !== 'boolean' ||
        !currentRoom.round.judgeAnswer(answerFor, data.question, counted)
      ) {
        return json(response, 409, {
          error: 'Этот ответ недоступен для оценки.',
        });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (action === 'advance') {
      const round = currentRoom.round.view();
      const nextQuestion = currentRoom.round.nextQuestion();
      const nextKind = nextQuestion?.kind;
      if (
        nextKind === 'hall-answer' &&
        !nextQuestion.hallVoteCounts &&
        currentRoom.players.size < 2
      ) {
        return json(response, 409, {
          error: 'Для опроса зала нужны хотя бы два игрока.',
        });
      }
      if (
        nextKind === 'seconds-auction' &&
        (currentRoom.teamCount === 1 || currentRoom.players.size < 2)
      ) {
        return json(response, 409, {
          error:
            'Для аукциона нужны две команды или хотя бы два игрока в личном зачёте.',
        });
      }
      if (
        data.phase === round.phase &&
        data.question === round.question &&
        (usesLivePerformer(nextKind) ||
          nextKind === 'karaoke-relay' ||
          nextKind === 'sing-emotion' ||
          nextKind === 'creative-line') &&
        currentRoom.players.size < 2
      ) {
        return json(response, 409, {
          error:
            nextKind === 'hum-song'
              ? 'Для раунда «Напой без слов» нужны хотя бы два игрока.'
              : nextKind === 'karaoke-relay'
                ? 'Для караоке-эстафеты нужны хотя бы два игрока.'
                : nextKind === 'sing-emotion'
                  ? 'Для раунда «Спой с эмоцией» нужны исполнитель и хотя бы один зритель.'
                  : nextKind === 'creative-line'
                    ? 'Для этого раунда нужны хотя бы два автора.'
                    : 'Для пантомимы нужны хотя бы два игрока.',
        });
      }
      if (currentRoom.teamCount && round.phase === 'waiting') {
        const { turns, error } = planTeamTurns(
          currentRoom.theme.questions,
          currentRoom.teamCount,
        );
        if (currentRoom.players.size < currentRoom.teamCount) {
          return json(response, 409, {
            error: 'Для каждой команды нужен хотя бы один игрок.',
          });
        }
        if (
          turns.length < currentRoom.teamCount &&
          !currentRoom.theme.questions.every(
            ({ kind }) =>
              kind === 'seconds-auction' ||
              kind === 'music-bingo' ||
              kind === 'topic-blitz' ||
              kind === 'hall-answer' ||
              kind === 'final-wager',
          )
        ) {
          return json(response, 409, {
            error:
              'Выберите игру с достаточным числом раундов для всех команд.',
          });
        }
        if (error) {
          return json(response, 409, { error });
        }
        if (
          currentRoom.theme.questions.some(
            ({ kind }) => kind === 'karaoke-relay',
          )
        ) {
          const members = [...currentRoom.players.values()];
          if (
            Array.from(
              { length: currentRoom.teamCount },
              (_, index) => index + 1,
            ).some(
              (team) =>
                members.filter((player) => player.team === team).length < 2,
            )
          ) {
            return json(response, 409, {
              error: 'Для эстафеты в каждой команде нужны хотя бы два игрока.',
            });
          }
        }
      }
      if (
        (data.phase !== 'waiting' &&
          data.phase !== 'revealed' &&
          data.phase !== 'round-ended') ||
        typeof data.question !== 'number' ||
        !currentRoom.round.advance(data.phase, data.question)
      ) {
        return json(response, 409, { error: 'Задание уже изменилось.' });
      }
      return json(response, 200, roomView(currentRoom));
    }
    if (data.finalStake !== undefined) {
      if (
        !playerId ||
        !player ||
        typeof data.question !== 'number' ||
        typeof data.finalStake !== 'number' ||
        !currentRoom.round.placeWager(playerId, data.question, data.finalStake)
      ) {
        return json(response, 409, {
          error: 'Ставка недоступна или превышает ваш счёт.',
        });
      }
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    if (data.hallChoice !== undefined) {
      if (
        !playerId ||
        !player ||
        typeof data.question !== 'number' ||
        typeof data.hallChoice !== 'number' ||
        (data.hallStage !== 'survey' && data.hallStage !== 'guess') ||
        !currentRoom.round.chooseHallAnswer(
          playerId,
          data.question,
          data.hallStage,
          data.hallChoice,
        )
      ) {
        return json(response, 409, {
          error: 'В этом этапе выбор уже недоступен.',
        });
      }
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    if (data.bingoCell !== undefined) {
      if (
        !playerId ||
        !player ||
        typeof data.question !== 'number' ||
        typeof data.bingoDraw !== 'number' ||
        typeof data.bingoCell !== 'number' ||
        !currentRoom.round.markBingo(
          playerId,
          data.question,
          data.bingoDraw,
          data.bingoCell,
        )
      ) {
        return json(response, 409, {
          error: 'Эту клетку уже нельзя отметить.',
        });
      }
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    if (data.bidSeconds !== undefined) {
      if (
        !playerId ||
        !player ||
        typeof data.question !== 'number' ||
        typeof data.bidSeconds !== 'number' ||
        !currentRoom.round.bidForSeconds(
          playerId,
          data.question,
          data.bidSeconds,
        )
      ) {
        return json(response, 409, {
          error: 'Ставка недоступна или уже принята.',
        });
      }
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    if (data.lineVote !== undefined) {
      if (
        !playerId ||
        !player ||
        typeof data.question !== 'number' ||
        typeof data.lineVote !== 'number' ||
        !currentRoom.round.voteForLine(playerId, data.question, data.lineVote)
      ) {
        return json(response, 409, {
          error: 'Голосование закрыто или эта строчка недоступна.',
        });
      }
      return json(response, 200, playerView(currentRoom, playerId, player));
    }
    const answer = typeof data.answer === 'string' ? data.answer.trim() : '';
    const selectedWord =
      typeof data.selectedWord === 'number' ? data.selectedWord : undefined;
    const round = currentRoom.round.view(playerId);
    const { kind } = round;
    const isSubstitution = kind === 'word-substitution';
    let maxLength = 80;
    if (kind === 'sing-missing-word') {
      maxLength = maxSungAnswerLength;
    }
    if (kind === 'reorder-lines') {
      maxLength = maxReorderAnswerLength;
    }
    if (kind === 'song-timeline') {
      maxLength = timelineSize * (maxSongTitleLength * 2 + ' — \n'.length) - 1;
    }
    if (kind === 'creative-line') {
      maxLength = maxCreativeLineLength;
    }
    if (kind === 'song-pair') {
      maxLength = maxSongPairAnswerLength;
    }
    if (
      kind === 'original-cover' ||
      kind === 'hum-song' ||
      kind === 'seconds-auction' ||
      kind === 'topic-blitz' ||
      kind === 'final-wager'
    ) {
      maxLength = maxSongTitleLength;
    }
    if (isSubstitution && !Number.isInteger(selectedWord)) {
      return json(response, 400, {
        error: 'Сначала отметь подменённое слово.',
      });
    }
    if ((!isSubstitution && !answer) || answer.length > maxLength) {
      return json(response, 400, {
        error: `Нужен ответ длиной от 1 до ${maxLength} символов.`,
      });
    }
    if (
      !playerId ||
      !player ||
      typeof data.question !== 'number' ||
      !currentRoom.round.submit(
        playerId,
        data.question,
        answer,
        selectedWord,
        typeof data.auctionAttempt === 'number'
          ? data.auctionAttempt
          : undefined,
      )
    ) {
      if (
        kind === 'topic-blitz' &&
        round.phase === 'answering' &&
        round.eligible &&
        data.question === round.question
      ) {
        return json(response, 409, {
          error: 'Проверь название. Одну песню можно назвать только один раз.',
        });
      }
      if (
        kind === 'word-search' &&
        round.phase === 'answering' &&
        round.eligible &&
        data.question === round.question
      ) {
        return json(response, 409, {
          error: 'В этой цепочке нет загаданного названия. Попробуй другую.',
        });
      }
      return json(response, 409, {
        error: 'Приём ответов на это задание закрыт.',
      });
    }
    return json(response, 200, playerView(currentRoom, playerId, player));
  };
}
