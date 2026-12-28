export interface FinalWagerView {
  stage: 'bet' | 'clip' | 'guess' | 'result';
  responses: number;
  participants: number;
  available?: number;
  stake?: number;
  canSubmit?: true;
  results?: readonly { label: string; stake: number; delta: number }[];
}
