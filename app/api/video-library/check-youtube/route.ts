import { NextRequest, NextResponse } from 'next/server';
import { createServerSupabase } from '@/lib/supabase/server';
import { classifyYoutubeVideo, type YoutubeVideoStatus } from '@/src/lib/youtubeEmbedCheck';

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

function durationSeconds(value?: string): number {
  const match = value?.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  return Number(match[1] || 0) * 86400 + Number(match[2] || 0) * 3600 + Number(match[3] || 0) * 60 + Number(match[4] || 0);
}

export async function GET(request: NextRequest) {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'Please sign in.' }, { status: 401 });
  const { data: profile } = await supabase.from('profiles').select('is_admin').eq('id', user.id).single();
  if (!profile?.is_admin) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 });

  const id = request.nextUrl.searchParams.get('id')?.trim() ?? '';
  if (!VIDEO_ID.test(id)) return NextResponse.json({ error: 'Enter a valid YouTube video link or ID.' }, { status: 400 });
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) return NextResponse.json({ error: 'YouTube verification is not configured. Set YOUTUBE_API_KEY on the server.' }, { status: 503 });

  try {
    const url = new URL('https://www.googleapis.com/youtube/v3/videos');
    url.searchParams.set('part', 'status,snippet,contentDetails');
    url.searchParams.set('id', id);
    url.searchParams.set('key', key);
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return NextResponse.json({ error: 'YouTube verification is unavailable. Check your API key and try again.' }, { status: 502 });
    const result = await response.json() as { items?: (YoutubeVideoStatus & {
      snippet?: { title?: string; channelTitle?: string; thumbnails?: { high?: { url?: string }; default?: { url?: string } } };
      contentDetails?: { duration?: string };
    })[] };
    const video = result.items?.[0];
    return NextResponse.json({
      ...classifyYoutubeVideo(video),
      channel: video?.snippet?.channelTitle ?? null,
      thumbnailUrl: video?.snippet?.thumbnails?.high?.url ?? video?.snippet?.thumbnails?.default?.url ?? null,
      durationSeconds: durationSeconds(video?.contentDetails?.duration),
    });
  } catch {
    return NextResponse.json({ error: 'Could not contact YouTube. Try again before saving.' }, { status: 502 });
  }
}
