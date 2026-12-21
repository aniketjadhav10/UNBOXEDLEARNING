export interface YoutubeVideoStatus {
  status?: { embeddable?: boolean; privacyStatus?: string };
  snippet?: { title?: string };
}

export function classifyYoutubeVideo(video: YoutubeVideoStatus | undefined): { embeddable: boolean; reason?: string; title?: string | null } {
  if (!video) return { embeddable: false, reason: 'This video is unavailable or private.' };
  if (video.status?.privacyStatus === 'private') return { embeddable: false, reason: 'This video is private.' };
  if (video.status?.embeddable !== true) return { embeddable: false, reason: 'The owner does not allow this video to play in embedded players.' };
  return { embeddable: true, title: video.snippet?.title ?? null };
}
