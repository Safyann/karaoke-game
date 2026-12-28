export const timelineSize = 3;

export interface TimelineSource {
  songId: string;
  year: number;
}

export interface TimelineEntry {
  recording: string;
  year: number;
}
