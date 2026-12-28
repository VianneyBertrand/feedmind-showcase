import type { FollowedCreator } from '@/hooks/useCreators';
import { getLandingShot } from '@/components/landing/landing-fixtures';
import type { FeedVideo } from '@/hooks/useFeed';

/** Real videos of the demo, so a story shows what the app really shows. */
export const VIDEOS = getLandingShot('fr').videos;
export const VIDEO: FeedVideo = VIDEOS[0];

/** A followed creator as the database returns it. */
export const CREATOR_ROWS = VIDEOS.slice(0, 3).map((v, i) => ({
  _id: `creator-${i}`,
  _creationTime: 0,
  userId: 'story',
  channelId: v.channel_id,
  channelName: v.channel_name,
  channelThumbnail: v.channel_thumbnail,
}));

export const CREATORS = VIDEOS.slice(0, 3).map((v) => ({
  channel_id: v.channel_id,
  channel_name: v.channel_name,
  channel_thumbnail: v.channel_thumbnail,
}));

/** `CREATOR_ROWS` as the screens receive them from `useCreators`. */
export const FOLLOWED: FollowedCreator[] = CREATOR_ROWS.map((row) => ({
  id: row._id,
  user_id: row.userId,
  channel_id: row.channelId,
  channel_name: row.channelName,
  channel_thumbnail: row.channelThumbnail,
  tag_id: null,
  subscriber_count: null,
  created_at: new Date(0).toISOString(),
}));
