export function RecordingTitle({
  title,
  year,
}: {
  title: string;
  year?: number;
}) {
  return (
    <p>
      Песня «{title}»{year === undefined ? '' : `, ${year}`}
    </p>
  );
}
