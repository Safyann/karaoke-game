import type { Round } from '../../../entities/room';

export function RoundRecordingTitle({ round }: { round: Round }) {
  const { songTitle, songArtist } = round;
  if (!songTitle) {
    return null;
  }
  const year = round.phase === 'revealed' ? round.releaseYear : undefined;
  return <RecordingTitle title={songTitle} artist={songArtist} year={year} />;
}

export function RecordingTitle({
  title,
  artist,
  year,
}: {
  title: string;
  artist?: string;
  year?: number;
}) {
  return (
    <p>
      Песня «{title}»{artist && ` · ${artist}`}
      {year === undefined ? '' : `, ${year}`}
    </p>
  );
}
