import { supabase } from './supabase';

export interface UlCategory {
  id: string;
  title: string;
  description: string | null;
  sort_order: number;
  active: boolean;
}

export interface UlApprovedVideo {
  id: string;
  youtube_id: string;
  youtube_url: string;
  title: string;
  description: string | null;
  category_id: string;
  thumbnail_url: string;
  duration_seconds: number;
  sort_order: number;
  is_todays_learning: boolean;
  is_approved: boolean;
  active: boolean;
}

export interface UlPlaylist {
  id: string;
  name: string;
  description: string | null;
  active: boolean;
}

export interface UlPlaylistVideo {
  playlist_id: string;
  video_id: string;
  sequence: number;
}

export type CategoryInput = Omit<UlCategory, 'id'>;
export type VideoInput = Omit<UlApprovedVideo, 'id'>;
export type PlaylistInput = Omit<UlPlaylist, 'id'>;

// The legacy ul_ tables are not represented in the generated Supabase schema.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

function throwIfError(error: unknown) {
  if (error) throw error;
}

export function extractYoutubeId(url: string): string {
  const value = url.trim();
  if (!value) return '';

  const directId = /^[a-zA-Z0-9_-]{11}$/.test(value);
  if (directId) return value;

  try {
    const parsed = new URL(value);
    const host = parsed.hostname.replace(/^www\./, '');

    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : '';
    }

    if (host === 'youtube.com' || host === 'm.youtube.com' || host.endsWith('.youtube.com')) {
      const watchId = parsed.searchParams.get('v');
      if (watchId) return /^[a-zA-Z0-9_-]{11}$/.test(watchId) ? watchId : '';

      const parts = parsed.pathname.split('/').filter(Boolean);
      if (['embed', 'shorts', 'live'].includes(parts[0])) return /^[a-zA-Z0-9_-]{11}$/.test(parts[1] ?? '') ? parts[1] : '';
    }
  } catch {
    return '';
  }

  return '';
}

export function youtubeThumbnailUrl(youtubeId: string): string {
  return youtubeId ? `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg` : '';
}

export interface YoutubeVerification {
  embeddable: boolean;
  reason?: string;
  title?: string | null;
  channel?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number;
}

export async function checkYoutubeEmbeddable(id: string, signal?: AbortSignal): Promise<YoutubeVerification> {
  const response = await fetch(`/api/video-library/check-youtube?id=${encodeURIComponent(id)}`, { signal });
  const result = await response.json() as YoutubeVerification & { error?: string };
  if (!response.ok) throw new Error(result.error || 'Could not verify this YouTube video.');
  return { ...result, embeddable: result.embeddable === true };
}

export async function fetchVideoLibraryData() {
  const [categoriesResult, videosResult, playlistsResult, playlistVideosResult] = await Promise.all([
    db.from('ul_categories').select('*').order('sort_order', { ascending: true }).order('title', { ascending: true }),
    db.from('ul_approved_videos').select('*').order('sort_order', { ascending: true }).order('title', { ascending: true }),
    db.from('ul_playlists').select('*').order('name', { ascending: true }),
    db.from('ul_playlist_videos').select('*').order('sequence', { ascending: true }),
  ]);

  throwIfError(categoriesResult.error);
  throwIfError(videosResult.error);
  throwIfError(playlistsResult.error);
  throwIfError(playlistVideosResult.error);

  return {
    categories: (categoriesResult.data ?? []) as UlCategory[],
    videos: (videosResult.data ?? []) as UlApprovedVideo[],
    playlists: (playlistsResult.data ?? []) as UlPlaylist[],
    playlistVideos: (playlistVideosResult.data ?? []) as UlPlaylistVideo[],
  };
}

export async function createCategory(input: CategoryInput) {
  const { data, error } = await db.from('ul_categories').insert(input).select('*').single();
  throwIfError(error);
  return data as UlCategory;
}

export async function updateCategory(id: string, input: CategoryInput) {
  const { data, error } = await db.from('ul_categories').update(input).eq('id', id).select('*').single();
  throwIfError(error);
  return data as UlCategory;
}

export async function deleteCategory(id: string) {
  const { error } = await db.from('ul_categories').delete().eq('id', id);
  throwIfError(error);
}

export async function createVideo(input: VideoInput) {
  const { data, error } = await db.from('ul_approved_videos').insert(input).select('*').single();
  throwIfError(error);
  return data as UlApprovedVideo;
}

export async function updateVideo(id: string, input: VideoInput) {
  const { data, error } = await db.from('ul_approved_videos').update(input).eq('id', id).select('*').single();
  throwIfError(error);
  return data as UlApprovedVideo;
}

export async function deleteVideo(id: string) {
  const { error } = await db.from('ul_approved_videos').delete().eq('id', id);
  throwIfError(error);
}

export async function createPlaylist(input: PlaylistInput) {
  const { data, error } = await db.from('ul_playlists').insert(input).select('*').single();
  throwIfError(error);
  return data as UlPlaylist;
}

export async function updatePlaylist(id: string, input: PlaylistInput) {
  const { data, error } = await db.from('ul_playlists').update(input).eq('id', id).select('*').single();
  throwIfError(error);
  return data as UlPlaylist;
}

export async function deletePlaylist(id: string) {
  const { error } = await db.from('ul_playlists').delete().eq('id', id);
  throwIfError(error);
}

export async function addVideoToPlaylist(playlistId: string, videoId: string, sequence: number) {
  const { error } = await db
    .from('ul_playlist_videos')
    .upsert({ playlist_id: playlistId, video_id: videoId, sequence }, { onConflict: 'playlist_id,video_id' });
  throwIfError(error);
}

export async function removeVideoFromPlaylist(playlistId: string, videoId: string) {
  const { error } = await db
    .from('ul_playlist_videos')
    .delete()
    .eq('playlist_id', playlistId)
    .eq('video_id', videoId);
  throwIfError(error);
}

export async function updatePlaylistVideoSequence(playlistId: string, videoId: string, sequence: number) {
  const { error } = await db
    .from('ul_playlist_videos')
    .update({ sequence })
    .eq('playlist_id', playlistId)
    .eq('video_id', videoId);
  throwIfError(error);
}
