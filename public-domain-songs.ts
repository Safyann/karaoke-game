const editions = [
  {
    title: 'Silent Night',
    artist: 'Franz Xaver Gruber',
    file: 'silent-night.wav',
    alternatives: ['Тихая ночь', 'Stille Nacht', 'Сайлент найт'],
  },
  {
    title: 'Joy to the World',
    artist: 'Lowell Mason',
    file: 'joy-to-the-world.wav',
    alternatives: ['Радуйся, мир', 'Джой ту зе ворлд'],
  },
  {
    title: 'O Come, All Ye Faithful',
    artist: 'John Francis Wade',
    file: 'adeste-fideles.wav',
    alternatives: ['Adeste Fideles', 'Придите, верные', 'Адэсте фиделес'],
  },
];

export const festiveSongs = editions.map(
  ({ title, artist, file, alternatives }, index) => {
    const suffix = String(index + 1).padStart(12, '0');
    return {
      id: `28010a00-1920-4000-8000-${suffix}`,
      title,
      artist,
      lyrics: '',
      createdAt: '1920-01-01T00:00:00.000Z',
      alternatives,
      assets: [
        {
          id: `28010a01-1920-4000-8000-${suffix}.wav`,
          kind: 'track' as const,
          name: file,
          type: 'audio/wav',
        },
      ],
    };
  },
);
