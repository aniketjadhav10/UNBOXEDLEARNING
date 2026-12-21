import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  Film,
  GripVertical,
  Layers3,
  ListVideo,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Eye,
  EyeOff,
  Trash2,
  X,
} from 'lucide-react';
import { useToast, useToastStore } from '../../store/useToastStore';
import {
  addVideoToPlaylist,
  checkYoutubeEmbeddable,
  createCategory,
  createPlaylist,
  createVideo,
  deleteCategory,
  deletePlaylist,
  deleteVideo,
  extractYoutubeId,
  fetchVideoLibraryData,
  removeVideoFromPlaylist,
  updateCategory,
  updatePlaylist,
  updatePlaylistVideoSequence,
  updateVideo,
  youtubeThumbnailUrl,
  type CategoryInput,
  type PlaylistInput,
  type UlApprovedVideo,
  type UlCategory,
  type UlPlaylistVideo,
  type VideoInput,
  type YoutubeVerification,
} from '../../services/videoLibraryService';

type TabKey = 'videos' | 'categories' | 'playlists' | 'tv';
type VideoFilter = 'all' | 'review' | 'live' | 'hidden' | 'issues';
type PlaybackCheck = 'checking' | 'available' | 'blocked' | 'error';

const inputClass = 'w-full min-h-10 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100 disabled:bg-slate-50';
const checkboxClass = 'h-4 w-4 rounded border-slate-300 text-violet-600 focus:ring-violet-500';
const emptyCategory: CategoryInput = { title: '', description: '', sort_order: 0, active: true };
const emptyPlaylist: PlaylistInput = { name: '', description: '', active: true };
const emptyVideo: VideoInput = {
  youtube_id: '',
  youtube_url: '',
  title: '',
  description: '',
  category_id: '',
  thumbnail_url: '',
  duration_seconds: 0,
  sort_order: 0,
  is_todays_learning: false,
  is_approved: false,
  active: false,
};

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function nextSort(rows: { sort_order?: number }[]) {
  return rows.reduce((max, row) => Math.max(max, row.sort_order ?? 0), 0) + 10;
}

function durationLabel(seconds: number) {
  if (!seconds) return '0 min';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes ? (rest ? `${minutes}m ${rest}s` : `${minutes} min`) : `${rest}s`;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="space-y-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">
      <span>{label}</span>
      {children}
    </label>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-600">
      <input className={checkboxClass} type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

function StatusPill({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span className={[
      'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold',
      active ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-500',
    ].join(' ')}>
      <span className={['h-1.5 w-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-slate-300'].join(' ')} />
      {children}
    </span>
  );
}

function EmptyPanel({ icon: Icon, title, description }: { icon: React.ElementType; title: string; description: string }) {
  return (
    <div className="rounded-lg border border-dashed border-slate-200 bg-white/70 px-5 py-10 text-center">
      <Icon className="mx-auto mb-3 text-slate-300" size={32} />
      <p className="text-sm font-bold text-slate-800">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{description}</p>
    </div>
  );
}

function CategoryForm({
  value,
  saving,
  editing,
  onChange,
  onCancel,
  onSubmit,
}: {
  value: CategoryInput;
  saving: boolean;
  editing: boolean;
  onChange: (value: CategoryInput) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="grid gap-3 rounded-lg border border-violet-100 bg-white p-4 shadow-card md:grid-cols-[1fr_1.4fr_110px_auto] md:items-end">
      <Field label="Title">
        <input className={inputClass} value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="Mindful Movement" />
      </Field>
      <Field label="Description">
        <input className={inputClass} value={value.description ?? ''} onChange={(event) => onChange({ ...value, description: event.target.value })} placeholder="Short description" />
      </Field>
      <Field label="Sort">
        <input className={inputClass} type="number" value={value.sort_order} onChange={(event) => onChange({ ...value, sort_order: Number(event.target.value) || 0 })} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Toggle label="Active" checked={value.active} onChange={(checked) => onChange({ ...value, active: checked })} />
        <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-bold text-white transition hover:bg-violet-700 active:scale-95 disabled:opacity-60" disabled={saving || !value.title.trim()} onClick={onSubmit}>
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
          {editing ? 'Update' : 'Add'}
        </button>
        {editing && <button className="min-h-10 rounded-lg px-3 text-sm font-bold text-slate-500 hover:bg-slate-100" onClick={onCancel}>Cancel</button>}
      </div>
    </div>
  );
}

function VideoForm({
  value,
  categories,
  saving,
  editing,
  onChange,
  onMetadata,
  onCancel,
  onSubmit,
}: {
  value: VideoInput;
  categories: UlCategory[];
  saving: boolean;
  editing: boolean;
  onChange: (value: VideoInput) => void;
  onMetadata: (id: string, result: YoutubeVerification) => void;
  onCancel: () => void;
  onSubmit: (approve: boolean) => void;
}) {
  const [verification, setVerification] = useState<{ id: string; state: 'checking' | 'allowed' | 'blocked' | 'error'; message: string; channel?: string | null }>({ id: '', state: 'error', message: '' });
  useEffect(() => {
    const id = value.youtube_id.trim();
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setVerification({ id, state: 'checking', message: 'Checking YouTube embed permission…' });
      try {
        const result = await checkYoutubeEmbeddable(id, controller.signal);
        if (controller.signal.aborted) return;
        setVerification({ id, state: result.embeddable ? 'allowed' : 'blocked', message: result.embeddable ? 'Embedding is allowed. Preview the content before approval.' : result.reason || 'This video cannot be embedded.', channel: result.channel });
        if (result.embeddable) onMetadata(id, result);
      } catch (error) {
        if (!controller.signal.aborted) setVerification({ id, state: 'error', message: messageFrom(error) });
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [value.youtube_id, onMetadata]);
  const currentCheck = verification.id === value.youtube_id.trim() ? verification : null;
  const canSave = currentCheck?.state === 'allowed';
  const validId = /^[A-Za-z0-9_-]{11}$/.test(value.youtube_id.trim());
  const setYoutubeUrl = (youtubeUrl: string) => {
    const youtubeId = extractYoutubeId(youtubeUrl);
    const previousAutoThumbnail = youtubeThumbnailUrl(value.youtube_id);
    const changedVideo = youtubeId !== value.youtube_id;
    onChange({ ...value, youtube_url: youtubeUrl, youtube_id: youtubeId, title: changedVideo ? '' : value.title, duration_seconds: changedVideo ? 0 : value.duration_seconds, thumbnail_url: !value.thumbnail_url || value.thumbnail_url === previousAutoThumbnail ? youtubeThumbnailUrl(youtubeId) : value.thumbnail_url });
  };
  const setYoutubeId = (youtubeId: string) => {
    const previousAutoThumbnail = youtubeThumbnailUrl(value.youtube_id);
    const changedVideo = youtubeId !== value.youtube_id;
    onChange({ ...value, youtube_id: youtubeId, youtube_url: /^[A-Za-z0-9_-]{11}$/.test(youtubeId) ? `https://www.youtube.com/watch?v=${youtubeId}` : '', title: changedVideo ? '' : value.title, duration_seconds: changedVideo ? 0 : value.duration_seconds, thumbnail_url: !value.thumbnail_url || value.thumbnail_url === previousAutoThumbnail ? youtubeThumbnailUrl(youtubeId) : value.thumbnail_url });
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-violet-100 bg-violet-50 p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700">1 · Add the video</p>
        <p className="mt-1 text-sm text-slate-600">Paste a YouTube link. The title, thumbnail, and duration fill automatically when available.</p>
        <div className="mt-3"><Field label="YouTube URL"><input autoFocus className={inputClass} value={value.youtube_url} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." /></Field></div>
        {!!(value.youtube_id || value.youtube_url) && <div role="status" className={`mt-3 rounded-lg border px-3 py-2 text-xs font-semibold ${canSave ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : currentCheck?.state === 'blocked' ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{currentCheck?.message || 'Enter a valid YouTube video URL to check embedding.'}</div>}
      </div>
      {canSave && <div>
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700">2 · Preview the content</p>
        <p className="mt-1 text-sm text-slate-600">Embedding permission does not confirm that the video is suitable for your child or will play on every TV.</p>
        <iframe title="YouTube embed preview" src={`https://www.youtube-nocookie.com/embed/${value.youtube_id}`} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture" allowFullScreen className="mt-3 aspect-video w-full rounded-xl border border-slate-200 bg-slate-100" />
        {currentCheck.channel && <p className="mt-2 text-xs text-slate-500">Channel: {currentCheck.channel}</p>}
      </div>}
      <div className="space-y-3">
        <p className="text-xs font-bold uppercase tracking-wide text-violet-700">3 · Organize and approve</p>
        <Field label="Display title"><input className={inputClass} value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="Video title" /></Field>
        <Field label="Category"><select className={inputClass} value={value.category_id} onChange={(event) => onChange({ ...value, category_id: event.target.value })}><option value="">Select category</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}{category.active ? '' : ' (hidden)'}</option>)}</select></Field>
        <Field label="Parent note (optional)"><textarea className={`${inputClass} min-h-20 resize-y`} value={value.description ?? ''} onChange={(event) => onChange({ ...value, description: event.target.value })} placeholder="Why this video is useful" /></Field>
        <details className="rounded-lg border border-slate-200 p-3 text-sm text-slate-600"><summary className="cursor-pointer font-semibold">More video details</summary><div className="mt-3 grid gap-3 sm:grid-cols-2"><Field label="YouTube ID"><input className={inputClass} value={value.youtube_id} onChange={(event) => setYoutubeId(event.target.value)} /></Field><Field label="Duration in seconds"><input className={inputClass} type="number" min={0} value={value.duration_seconds} onChange={(event) => onChange({ ...value, duration_seconds: Number(event.target.value) || 0 })} /></Field><Field label="Sort order"><input className={inputClass} type="number" value={value.sort_order} onChange={(event) => onChange({ ...value, sort_order: Number(event.target.value) || 0 })} /></Field><Field label="Thumbnail URL"><input className={inputClass} value={value.thumbnail_url} onChange={(event) => onChange({ ...value, thumbnail_url: event.target.value })} /></Field></div></details>
      </div>
      <div className="sticky bottom-0 -mx-4 flex flex-wrap gap-2 border-t border-slate-200 bg-white px-4 py-3 sm:-mx-6 sm:px-6">
        <button className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-bold text-slate-700 disabled:opacity-50" disabled={saving || !value.title.trim() || !value.category_id || !validId} onClick={() => onSubmit(false)}><Save size={16} />Save draft</button>
        <button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-bold text-white disabled:opacity-50" disabled={saving || !value.title.trim() || !value.category_id || !canSave || !categories.find((category) => category.id === value.category_id)?.active} onClick={() => onSubmit(true)}><ShieldCheck size={16} />{editing && value.is_approved ? 'Save and keep on TV' : 'Approve for TV'}</button>
        <button className="min-h-11 px-3 text-sm font-semibold text-slate-500" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

export function VideoLibraryPage() {
  const toast = useToast();
  const showLoadError = useToastStore((state) => state.error);
  const [tab, setTab] = useState<TabKey>('videos');
  const [categories, setCategories] = useState<UlCategory[]>([]);
  const [videos, setVideos] = useState<UlApprovedVideo[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string; description: string | null; active: boolean }[]>([]);
  const [playlistVideos, setPlaylistVideos] = useState<UlPlaylistVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [videoFilter, setVideoFilter] = useState<VideoFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [videoOpen, setVideoOpen] = useState(false);
  const [playbackChecks, setPlaybackChecks] = useState<Record<string, PlaybackCheck>>({});
  const [checkingAll, setCheckingAll] = useState(false);
  const [categoryForm, setCategoryForm] = useState<CategoryInput>(emptyCategory);
  const [videoForm, setVideoForm] = useState<VideoInput>(emptyVideo);
  const [playlistForm, setPlaylistForm] = useState<PlaylistInput>(emptyPlaylist);
  const [editingCategory, setEditingCategory] = useState<string | null>(null);
  const [editingVideo, setEditingVideo] = useState<string | null>(null);
  const [editingPlaylist, setEditingPlaylist] = useState<string | null>(null);
  const [selectedVideoId, setSelectedVideoId] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchVideoLibraryData();
      setCategories(data.categories);
      setVideos(data.videos);
      setPlaylists(data.playlists);
      setPlaylistVideos(data.playlistVideos);
    } catch (error) {
      toast.error(messageFrom(error), 'Could not load video library');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVideoLibraryData().then((data) => {
      setCategories(data.categories);
      setVideos(data.videos);
      setPlaylists(data.playlists);
      setPlaylistVideos(data.playlistVideos);
    }).catch((error) => showLoadError(messageFrom(error), 'Could not load video library')).finally(() => setLoading(false));
  }, [showLoadError]);

  const categoryById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const todaysPlaylist = useMemo(() => playlists.find((playlist) => playlist.name.trim().toLowerCase() === "today's learning"), [playlists]);
  const todaysMappings = useMemo(() => {
    if (!todaysPlaylist) return [];
    return playlistVideos.filter((item) => item.playlist_id === todaysPlaylist.id).sort((a, b) => a.sequence - b.sequence);
  }, [playlistVideos, todaysPlaylist]);
  const todaysVideoIds = useMemo(() => new Set(todaysMappings.map((item) => item.video_id)), [todaysMappings]);
  const todaysVideos = useMemo(() => todaysMappings.map((item) => videos.find((video) => video.id === item.video_id)).filter(Boolean) as UlApprovedVideo[], [todaysMappings, videos]);
  const isLive = useCallback((video: UlApprovedVideo) => video.is_approved && video.active && Boolean(categoryById.get(video.category_id)?.active), [categoryById]);
  const liveVideos = useMemo(() => videos.filter(isLive), [videos, isLive]);
  const reviewCount = videos.filter((video) => !video.is_approved).length;
  const hiddenCount = videos.length - reviewCount - liveVideos.length;
  const filteredVideos = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return videos.filter((video) => {
      if (categoryFilter !== 'all' && video.category_id !== categoryFilter) return false;
      if (videoFilter === 'review' && video.is_approved) return false;
      if (videoFilter === 'live' && !isLive(video)) return false;
      if (videoFilter === 'hidden' && (!video.is_approved || isLive(video))) return false;
      if (videoFilter === 'issues' && playbackChecks[video.id] !== 'blocked') return false;
      return !needle || [video.title, video.description, video.youtube_id, categoryById.get(video.category_id)?.title].some((value) => String(value ?? '').toLowerCase().includes(needle));
    });
  }, [categoryById, categoryFilter, isLive, playbackChecks, query, videoFilter, videos]);

  const checkPlayback = async (video: UlApprovedVideo) => {
    setPlaybackChecks((previous) => ({ ...previous, [video.id]: 'checking' }));
    try {
      const result = await checkYoutubeEmbeddable(video.youtube_id);
      setPlaybackChecks((previous) => ({ ...previous, [video.id]: result.embeddable ? 'available' : 'blocked' }));
    } catch {
      setPlaybackChecks((previous) => ({ ...previous, [video.id]: 'error' }));
    }
  };
  const checkSavedVideos = async () => {
    setCheckingAll(true);
    try {
      for (const video of videos) await checkPlayback(video);
    } finally {
      setCheckingAll(false);
    }
  };

  const openNewVideo = () => {
    setEditingVideo(null);
    setVideoForm({ ...emptyVideo, category_id: categories.find((category) => category.active)?.id ?? categories[0]?.id ?? '', sort_order: nextSort(videos) });
    setVideoOpen(true);
  };
  const openVideo = (video: UlApprovedVideo) => {
    setEditingVideo(video.id);
    setVideoForm({ ...video, description: video.description ?? '' });
    setVideoOpen(true);
  };
  const applyMetadata = useCallback((id: string, result: YoutubeVerification) => {
    setVideoForm((previous) => previous.youtube_id !== id ? previous : {
      ...previous,
      title: previous.title || result.title || '',
      thumbnail_url: !previous.thumbnail_url || previous.thumbnail_url === youtubeThumbnailUrl(id) ? result.thumbnailUrl || youtubeThumbnailUrl(id) : previous.thumbnail_url,
      duration_seconds: previous.duration_seconds || result.durationSeconds || 0,
    });
  }, []);

  const runSave = async (action: () => Promise<void>, success: string) => {
    setSaving(true);
    try {
      await action();
      toast.success(success);
      await load();
    } catch (error) {
      toast.error(messageFrom(error), 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const saveCategory = () => runSave(async () => {
    if (editingCategory) await updateCategory(editingCategory, categoryForm);
    else await createCategory(categoryForm);
    setEditingCategory(null);
    setCategoryForm({ ...emptyCategory, sort_order: nextSort(categories) + (editingCategory ? 0 : 10) });
  }, editingCategory ? 'Category updated.' : 'Category added.');

  const saveVideo = async (approve: boolean) => {
    setSaving(true);
    try {
    const youtubeId = videoForm.youtube_id || extractYoutubeId(videoForm.youtube_url);
    if (videos.some((video) => video.youtube_id === youtubeId && video.id !== editingVideo)) throw new Error('This YouTube video is already in your library.');
    if (approve && !categories.find((category) => category.id === videoForm.category_id)?.active) throw new Error('Choose an active category before approving this video.');
    const verification = approve ? await checkYoutubeEmbeddable(youtubeId) : null;
    if (approve && !verification?.embeddable) throw new Error(verification?.reason || 'This video cannot be embedded.');
    const payload = { ...videoForm, youtube_id: youtubeId, youtube_url: `https://www.youtube.com/watch?v=${youtubeId}`, thumbnail_url: videoForm.thumbnail_url || verification?.thumbnailUrl || youtubeThumbnailUrl(youtubeId), is_approved: approve, active: approve };
    if (editingVideo) await updateVideo(editingVideo, payload);
    else await createVideo(payload);
    if (editingVideo) setPlaybackChecks((previous) => {
      const next = { ...previous };
      delete next[editingVideo];
      return next;
    });
    setEditingVideo(null);
    setVideoOpen(false);
    toast.success(approve ? 'Video approved for TV.' : 'Video saved as draft.');
    await load();
    } catch (error) {
      toast.error(messageFrom(error), 'Could not save video');
    } finally {
      setSaving(false);
    }
  };

  const savePlaylist = () => runSave(async () => {
    if (editingPlaylist) await updatePlaylist(editingPlaylist, playlistForm);
    else await createPlaylist(playlistForm);
    setEditingPlaylist(null);
    setPlaylistForm(emptyPlaylist);
  }, editingPlaylist ? 'Playlist updated.' : 'Playlist added.');

  const createTodaysPlaylist = () => runSave(async () => {
    await createPlaylist({ name: "Today's Learning", description: 'Daily learning playlist shown in the TV app.', active: true });
  }, "Today's Learning playlist created.");

  const addSelectedVideo = () => runSave(async () => {
    if (!todaysPlaylist || !selectedVideoId) return;
    const video = videos.find((item) => item.id === selectedVideoId);
    if (!video || !isLive(video)) throw new Error('Only approved videos in active categories can be added to Today’s Learning.');
    await addVideoToPlaylist(todaysPlaylist.id, selectedVideoId, todaysMappings.length + 1);
    if (!video.is_todays_learning) await updateVideo(video.id, { ...video, is_todays_learning: true });
    setSelectedVideoId('');
  }, "Video added to Today's Learning.");

  const removeSelectedVideo = (video: UlApprovedVideo) => runSave(async () => {
    if (!todaysPlaylist) return;
    await removeVideoFromPlaylist(todaysPlaylist.id, video.id);
    await updateVideo(video.id, { ...video, is_todays_learning: false });
  }, "Video removed from Today's Learning.");

  const moveVideo = (videoId: string, direction: -1 | 1) => runSave(async () => {
    if (!todaysPlaylist) return;
    const index = todaysMappings.findIndex((item) => item.video_id === videoId);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= todaysMappings.length) return;
    const current = todaysMappings[index];
    const swap = todaysMappings[swapIndex];
    await Promise.all([
      updatePlaylistVideoSequence(todaysPlaylist.id, current.video_id, swap.sequence),
      updatePlaylistVideoSequence(todaysPlaylist.id, swap.video_id, current.sequence),
    ]);
  }, 'Playlist order updated.');

  const tabs: { key: TabKey; label: string; icon: React.ElementType }[] = [
    { key: 'videos', label: 'Videos', icon: Film },
    { key: 'categories', label: 'Categories', icon: Layers3 },
    { key: 'playlists', label: 'Playlists', icon: ListVideo },
    { key: 'tv', label: 'TV view', icon: Eye },
  ];

  return (
    <div className="min-w-0 space-y-5 pb-24">
      <div className="rounded-lg border border-white/70 bg-gradient-to-br from-white via-blue-50 to-violet-50 p-4 shadow-card sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-500">Admin Tools</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-950">Video Library</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Review YouTube videos and choose what appears in your child’s TV library.</p>
          </div>
          <div className="flex flex-wrap gap-2"><button className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-violet-100 bg-white px-4 text-sm font-bold text-violet-700 shadow-sm" onClick={load} disabled={loading}><RefreshCw size={16} className={loading ? 'animate-spin' : ''} />Refresh</button><button className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-violet-700 px-4 text-sm font-bold text-white shadow-sm disabled:opacity-50" onClick={openNewVideo} disabled={categories.length === 0}><Plus size={16} />Add video</button></div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button onClick={() => { setTab('videos'); setVideoFilter('review'); }} className="rounded-xl border border-amber-100 bg-white/85 p-3 text-left"><p className="text-[11px] font-bold uppercase text-slate-500">Needs review</p><p className="mt-1 text-2xl font-bold text-amber-700">{reviewCount}</p></button>
          <button onClick={() => { setTab('videos'); setVideoFilter('live'); }} className="rounded-xl border border-emerald-100 bg-white/85 p-3 text-left"><p className="text-[11px] font-bold uppercase text-slate-500">On TV</p><p className="mt-1 text-2xl font-bold text-emerald-700">{liveVideos.length}</p></button>
          <button onClick={() => { setTab('videos'); setVideoFilter('hidden'); }} className="rounded-xl border border-slate-200 bg-white/85 p-3 text-left"><p className="text-[11px] font-bold uppercase text-slate-500">Hidden</p><p className="mt-1 text-2xl font-bold text-slate-700">{hiddenCount}</p></button>
          <button onClick={() => setTab('categories')} className="rounded-xl border border-violet-100 bg-white/85 p-3 text-left"><p className="text-[11px] font-bold uppercase text-slate-500">Categories</p><p className="mt-1 text-2xl font-bold text-violet-700">{categories.length}</p></button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 shadow-card hide-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button key={item.key} className={['inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-md px-3 text-sm font-bold transition active:scale-95', active ? 'bg-violet-600 text-white shadow-sm' : 'text-slate-500 hover:bg-slate-50'].join(' ')} onClick={() => setTab(item.key)}>
              <Icon size={16} />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-lg border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500 shadow-card">
          <Loader2 className="mx-auto mb-3 animate-spin text-violet-500" size={28} />
          Loading video library...
        </div>
      ) : tab === 'categories' ? (
        <div className="space-y-4">
          <CategoryForm value={categoryForm} saving={saving} editing={Boolean(editingCategory)} onChange={setCategoryForm} onSubmit={saveCategory} onCancel={() => { setEditingCategory(null); setCategoryForm({ ...emptyCategory, sort_order: nextSort(categories) }); }} />
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {categories.map((category) => (
              <div key={category.id} className="rounded-lg border border-violet-100 bg-white p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-950">{category.title}</h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{category.description || 'No description yet.'}</p>
                  </div>
                  <StatusPill active={category.active}>{category.active ? 'Active' : 'Hidden'}</StatusPill>
                </div>
                <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <span className="text-xs font-bold text-slate-400">{videos.filter((video) => video.category_id === category.id).length} videos · Sort {category.sort_order}</span>
                  <div className="flex gap-1">
                    <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" aria-label={`Edit ${category.title}`} onClick={() => { setEditingCategory(category.id); setCategoryForm({ title: category.title, description: category.description ?? '', sort_order: category.sort_order, active: category.active }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Edit3 size={16} /></button>
                    <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-30" aria-label={`Delete ${category.title}`} title={videos.some((video) => video.category_id === category.id) ? 'Move or remove the videos first. You can also hide this category.' : 'Delete empty category'} disabled={videos.some((video) => video.category_id === category.id) || saving} onClick={() => window.confirm(`Delete empty category ${category.title}?`) && void runSave(() => deleteCategory(category.id), 'Category deleted.')}><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {categories.length === 0 && <EmptyPanel icon={Layers3} title="No categories yet" description="Add a category before creating approved videos." />}
        </div>
      ) : tab === 'videos' ? (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-950">Your videos</h2><p className="text-sm text-slate-500">Review drafts, organize categories, and approve videos for TV.</p></div><button disabled={checkingAll || videos.length === 0} onClick={() => void checkSavedVideos()} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 disabled:opacity-50"><RefreshCw size={14} className={checkingAll ? 'animate-spin' : ''} />{checkingAll ? 'Checking…' : 'Check saved videos'}</button></div>
            <div className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_190px]">
              <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label="Search videos" className={`${inputClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by title, category, or ID" /></div>
              <select aria-label="Filter by category" className={inputClass} value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">All categories</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}</select>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">{([['all', 'All'], ['review', 'Needs review'], ['live', 'On TV'], ['hidden', 'Hidden'], ['issues', 'Playback issues']] as [VideoFilter, string][]).map(([key, label]) => <button key={key} onClick={() => setVideoFilter(key)} className={`min-h-9 rounded-full px-3 text-xs font-bold ${videoFilter === key ? 'bg-violet-700 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>{label}</button>)}</div>
          </div>
          <div className="grid gap-3 xl:grid-cols-2">
            {filteredVideos.map((video) => (
              <div key={video.id} className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-card sm:grid-cols-[150px_1fr]">
                <div className="aspect-video overflow-hidden rounded-lg bg-slate-100 sm:mt-1">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={video.thumbnail_url || youtubeThumbnailUrl(video.youtube_id)} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-950">{video.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{video.description || 'No description yet.'}</p>
                    </div>
                    <StatusPill active={isLive(video)}>{isLive(video) ? 'On TV' : !video.is_approved ? 'Needs review' : 'Hidden'}</StatusPill>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-slate-500">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">{categoryById.get(video.category_id)?.title ?? 'No category'}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">{durationLabel(video.duration_seconds)}</span>
                    {todaysVideoIds.has(video.id) && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">Today’s Learning</span>}
                    {playbackChecks[video.id] && <span className={`rounded-full px-2.5 py-1 ${playbackChecks[video.id] === 'blocked' ? 'bg-rose-50 text-rose-700' : playbackChecks[video.id] === 'available' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{playbackChecks[video.id] === 'blocked' ? 'Playback issue' : playbackChecks[video.id] === 'available' ? 'Embed allowed' : playbackChecks[video.id] === 'checking' ? 'Checking…' : 'Check unavailable'}</span>}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <span className="truncate text-xs font-bold text-slate-400">{video.youtube_id}</span>
                    <div className="flex items-center gap-1">
                      <button className="min-h-10 rounded-lg px-2 text-xs font-bold text-violet-700 hover:bg-violet-50" onClick={() => openVideo(video)}>{video.is_approved ? 'View / edit' : 'Review'}</button>
                      {isLive(video) && <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label={`Hide ${video.title} from TV`} disabled={saving} onClick={() => void runSave(async () => { await updateVideo(video.id, { ...video, active: false }); }, 'Video hidden from TV.')}><EyeOff size={16} /></button>}
                      <button className="min-h-10 rounded-lg p-2 text-rose-500 hover:bg-rose-50" aria-label={`Delete ${video.title}`} disabled={saving} onClick={() => window.confirm(`Permanently delete ${video.title}?`) && void runSave(() => deleteVideo(video.id), 'Video deleted.')}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {filteredVideos.length === 0 && <EmptyPanel icon={Film} title="No videos found" description={videoFilter === 'issues' ? 'Run Check saved videos to find links that YouTube no longer permits embedding.' : videos.length ? 'Try another filter or search.' : 'Add a category, then paste a YouTube URL to start reviewing videos.'} />}
        </div>
      ) : tab === 'playlists' ? (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_420px]">
          <div className="space-y-4">
            <div className="grid gap-3 rounded-lg border border-emerald-100 bg-white p-4 shadow-card md:grid-cols-[1fr_1.3fr_auto_auto] md:items-end">
              <Field label="Playlist name"><input className={inputClass} value={playlistForm.name} onChange={(event) => setPlaylistForm({ ...playlistForm, name: event.target.value })} placeholder="Today's Learning" /></Field>
              <Field label="Description"><input className={inputClass} value={playlistForm.description ?? ''} onChange={(event) => setPlaylistForm({ ...playlistForm, description: event.target.value })} placeholder="Playlist purpose" /></Field>
              <Toggle label="Active" checked={playlistForm.active} onChange={(checked) => setPlaylistForm({ ...playlistForm, active: checked })} />
              <div className="flex gap-2">
                <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60" disabled={saving || !playlistForm.name.trim()} onClick={savePlaylist}>{saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}{editingPlaylist ? 'Update' : 'Add'}</button>
                {editingPlaylist && <button className="min-h-10 rounded-lg px-3 text-sm font-bold text-slate-500 hover:bg-slate-100" onClick={() => { setEditingPlaylist(null); setPlaylistForm(emptyPlaylist); }}>Cancel</button>}
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {playlists.map((playlist) => (
                <div key={playlist.id} className="rounded-lg border border-emerald-100 bg-white p-4 shadow-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-950">{playlist.name}</h3>
                      <p className="mt-1 text-xs leading-5 text-slate-500">{playlist.description || 'No description yet.'}</p>
                    </div>
                    <StatusPill active={playlist.active}>{playlist.active ? 'Active' : 'Hidden'}</StatusPill>
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-slate-400">
                    <span>{playlistVideos.filter((item) => item.playlist_id === playlist.id).length} videos</span>
                    <div className="flex gap-1">
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" onClick={() => { setEditingPlaylist(playlist.id); setPlaylistForm({ name: playlist.name, description: playlist.description ?? '', active: playlist.active }); }}><Edit3 size={16} /></button>
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" onClick={() => window.confirm(`Delete ${playlist.name}?`) && void runSave(() => deletePlaylist(playlist.id), 'Playlist deleted.')}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-lg border border-emerald-100 bg-gradient-to-br from-emerald-50 via-white to-cyan-50 p-4 shadow-card">
            <div>
              <h2 className="text-lg font-bold text-slate-950">Today’s Learning</h2>
              <p className="mt-1 text-sm text-slate-500">Choose the videos and order sent to the TV app daily playlist.</p>
            </div>
            {!todaysPlaylist ? (
              <button className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-95" onClick={createTodaysPlaylist}><Plus size={16} />Create Today’s Learning playlist</button>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <select className={inputClass} value={selectedVideoId} onChange={(event) => setSelectedVideoId(event.target.value)}>
                    <option value="">Select a video to add</option>
                    {videos.filter((video) => isLive(video) && !todaysVideoIds.has(video.id)).map((video) => <option key={video.id} value={video.id}>{video.title}</option>)}
                  </select>
                  <button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60" disabled={!selectedVideoId || saving} onClick={addSelectedVideo}><Plus size={16} />Add</button>
                </div>
                <div className="space-y-2">
                  {todaysVideos.map((video, index) => (
                    <div key={video.id} className="flex items-center gap-2 rounded-lg border border-white bg-white/90 p-2 shadow-sm">
                      <GripVertical size={16} className="hidden shrink-0 text-slate-300 sm:block" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">{index + 1}. {video.title}</p>
                        <p className="text-[11px] font-semibold text-slate-400">{durationLabel(video.duration_seconds)}{!isLive(video) ? ' · Hidden from TV view' : ''}</p>
                      </div>
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={index === 0} onClick={() => moveVideo(video.id, -1)} aria-label="Move up"><ArrowUp size={16} /></button>
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={index === todaysVideos.length - 1} onClick={() => moveVideo(video.id, 1)} aria-label="Move down"><ArrowDown size={16} /></button>
                      <button className="min-h-10 rounded-lg p-2 text-rose-500 hover:bg-rose-50" onClick={() => removeSelectedVideo(video)} aria-label="Remove"><X size={16} /></button>
                    </div>
                  ))}
                  {todaysVideos.length === 0 && <EmptyPanel icon={ListVideo} title="No videos in today's playlist" description="Add approved videos to control what appears in the TV app today." />}
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-violet-100 bg-white p-5 shadow-card"><div className="flex items-center gap-2 text-violet-700"><Eye size={20} /><h2 className="text-lg font-bold text-slate-950">Child’s TV view</h2></div><p className="mt-1 text-sm text-slate-600">Preview of approved, active videos in active categories. The Android app must apply the same filters when it loads videos.</p><p className="mt-3 text-xs font-semibold text-slate-500">{liveVideos.length} videos across {categories.filter((category) => category.active && liveVideos.some((video) => video.category_id === category.id)).length} categories</p></div>
          {categories.filter((category) => category.active).map((category) => {
            const categoryVideos = liveVideos.filter((video) => video.category_id === category.id);
            if (!categoryVideos.length) return null;
            return <section key={category.id} className="rounded-xl border border-slate-200 bg-white p-4 shadow-card"><div className="mb-3 flex items-center justify-between gap-3"><h3 className="font-bold text-slate-900">{category.title}</h3><span className="text-xs font-semibold text-slate-500">{categoryVideos.length} videos</span></div><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{categoryVideos.map((video) => <div key={video.id} className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"><div className="aspect-video bg-slate-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="h-full w-full object-cover" src={video.thumbnail_url || youtubeThumbnailUrl(video.youtube_id)} alt="" />
            </div><div className="p-3"><p className="line-clamp-2 text-sm font-bold text-slate-900">{video.title}</p><p className="mt-1 text-xs text-slate-500">{durationLabel(video.duration_seconds)}</p></div></div>)}</div></section>;
          })}
          {liveVideos.length === 0 && <EmptyPanel icon={Eye} title="Nothing is approved for TV yet" description="Review a video and approve it in an active category to see it here." />}
        </div>
      )}

      {videoOpen && <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setVideoOpen(false); }}><div role="dialog" aria-modal="true" aria-label={editingVideo ? 'Review video' : 'Add video'} className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl"><div className="flex items-center justify-between border-b border-slate-200 px-4 py-4 sm:px-6"><div><p className="text-xs font-bold uppercase tracking-wide text-violet-600">Video review</p><h2 className="text-xl font-bold text-slate-950">{editingVideo ? 'Review video' : 'Add a video'}</h2></div><button aria-label="Close video editor" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" onClick={() => setVideoOpen(false)} disabled={saving}><X size={20} /></button></div><div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 sm:px-6"><VideoForm value={videoForm} categories={categories} saving={saving} editing={Boolean(editingVideo)} onChange={setVideoForm} onMetadata={applyMetadata} onSubmit={saveVideo} onCancel={() => setVideoOpen(false)} /></div></div></div>}

      <div className="rounded-lg border border-cyan-100 bg-cyan-50/80 p-4 text-xs leading-5 text-cyan-900">
        <div className="flex items-start gap-2">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <p>Check playback on the Android TV before relying on a video. YouTube may change availability after approval.</p>
        </div>
      </div>
    </div>
  );
}
