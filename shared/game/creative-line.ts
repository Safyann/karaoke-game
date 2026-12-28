export const maxCreativeLineLength = 140;
export const creativeLineVoteSeconds = 20;

export interface CreativeLineView {
  song: string;
  artist?: string;
  ballot?: readonly {
    text: string;
    own?: true;
    result?: { author: string; votes: number; winner: boolean };
  }[];
}
