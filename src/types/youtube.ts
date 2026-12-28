/** A channel returned by the creator search (`convex/creators.search`). */
export interface YouTubeChannelResult {
  channelId: string;
  channelTitle: string;
  description: string;
  thumbnailUrl: string;
  subscriberCount?: string;
  /** The words it was found with: following it needs them. */
  search: string;
}
