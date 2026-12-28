export const auctionBidOptions = [2, 4, 6, 8] as const;
export type AuctionSeconds = (typeof auctionBidOptions)[number];
export const auctionBiddingSeconds = 20;

export interface SecondsAuctionView {
  stage: 'bidding' | 'clip' | 'guess' | 'result';
  bidCount: number;
  entrantCount: number;
  canBid?: true;
  ownBid?: AuctionSeconds;
  current?: { attempt: number; seconds: AuctionSeconds; label: string };
  winner?: string;
}
