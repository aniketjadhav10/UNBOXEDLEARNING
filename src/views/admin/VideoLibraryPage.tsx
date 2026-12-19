import { useEffect, useMemo, useState } from 'react';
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
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../../store/useToastStore';
import {
  addVideoToPlaylist,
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
} from '../../services/videoLibraryService';

type TabKey = 'categories' | 'videos' | 'playlists';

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
  is_approved: true,
  active: true,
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
  onCancel,
  onSubmit,
}: {
  value: VideoInput;
  categories: UlCategory[];
  saving: boolean;
  editing: boolean;
  onChange: (value: VideoInput) => void;
  onCancel: () => void;
  onSubmit: () => void;
}) {
  const setYoutubeUrl = (youtubeUrl: string) => {
    const youtubeId = extractYoutubeId(youtubeUrl);
    onChange({ ...value, youtube_url: youtubeUrl, youtube_id: youtubeId, thumbnail_url: value.thumbnail_url || youtubeThumbnailUrl(youtubeId) });
  };

  return (
    <div className="rounded-lg border border-blue-100 bg-white p-4 shadow-card">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <Field label="YouTube URL">
          <input className={inputClass} value={value.youtube_url} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
        </Field>
        <Field label="YouTube ID">
          <input className={inputClass} value={value.youtube_id} onChange={(event) => onChange({ ...value, youtube_id: event.target.value, thumbnail_url: value.thumbnail_url || youtubeThumbnailUrl(event.target.value) })} />
        </Field>
        <Field label="Title">
          <input className={inputClass} value={value.title} onChange={(event) => onChange({ ...value, title: event.target.value })} placeholder="Video title" />
        </Field>
        <Field label="Category">
          <select className={inputClass} value={value.category_id} onChange={(event) => onChange({ ...value, category_id: event.target.value })}>
            <option value="">Select category</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.title}</option>)}
          </select>
        </Field>
        <Field label="Duration seconds">
          <input className={inputClass} type="number" min={0} value={value.duration_seconds} onChange={(event) => onChange({ ...value, duration_seconds: Number(event.target.value) || 0 })} />
        </Field>
        <Field label="Sort">
          <input className={inputClass} type="number" value={value.sort_order} onChange={(event) => onChange({ ...value, sort_order: Number(event.target.value) || 0 })} />
        </Field>
        <Field label="Thumbnail URL">
          <input className={inputClass} value={value.thumbnail_url} onChange={(event) => onChange({ ...value, thumbnail_url: event.target.value })} />
        </Field>
        <div className="flex flex-wrap items-end gap-2">
          <Toggle label="Approved" checked={value.is_approved} onChange={(checked) => onChange({ ...value, is_approved: checked })} />
          <Toggle label="Active" checked={value.active} onChange={(checked) => onChange({ ...value, active: checked })} />
          <Toggle label="Today's" checked={value.is_todays_learning} onChange={(checked) => onChange({ ...value, is_todays_learning: checked })} />
        </div>
      </div>
      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
        <Field label="Description">
          <textarea className={`${inputClass} min-h-20 resize-y`} value={value.description ?? ''} onChange={(event) => onChange({ ...value, description: event.target.value })} placeholder="What this video supports" />
        </Field>
        <div className="flex flex-wrap gap-2">
          <button className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white transition hover:bg-blue-700 active:scale-95 disabled:opacity-60" disabled={saving || !value.title.trim() || !value.youtube_id.trim() || !value.category_id} onClick={onSubmit}>
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            {editing ? 'Update Video' : 'Add Video'}
          </button>
          {editing && <button className="min-h-10 rounded-lg px-3 text-sm font-bold text-slate-500 hover:bg-slate-100" onClick={onCancel}>Cancel</button>}
        </div>
      </div>
    </div>
  );
}

export function VideoLibraryPage() {
  const toast = useToast();
  const [tab, setTab] = useState<TabKey>('categories');
  const [categories, setCategories] = useState<UlCategory[]>([]);
  const [videos, setVideos] = useState<UlApprovedVideo[]>([]);
  const [playlists, setPlaylists] = useState<{ id: string; name: string; description: string | null; active: boolean }[]>([]);
  const [playlistVideos, setPlaylistVideos] = useState<UlPlaylistVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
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

  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (!editingCategory) setCategoryForm({ ...emptyCategory, sort_order: nextSort(categories) });
  }, [categories, editingCategory]);
  useEffect(() => {
    if (!editingVideo) setVideoForm({ ...emptyVideo, category_id: categories[0]?.id ?? '', sort_order: nextSort(videos) });
  }, [categories, videos, editingVideo]);

  const categoryById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const todaysPlaylist = useMemo(() => playlists.find((playlist) => playlist.name.trim().toLowerCase() === "today's learning"), [playlists]);
  const todaysMappings = useMemo(() => {
    if (!todaysPlaylist) return [];
    return playlistVideos.filter((item) => item.playlist_id === todaysPlaylist.id).sort((a, b) => a.sequence - b.sequence);
  }, [playlistVideos, todaysPlaylist]);
  const todaysVideoIds = useMemo(() => new Set(todaysMappings.map((item) => item.video_id)), [todaysMappings]);
  const todaysVideos = useMemo(() => todaysMappings.map((item) => videos.find((video) => video.id === item.video_id)).filter(Boolean) as UlApprovedVideo[], [todaysMappings, videos]);
  const filteredVideos = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return videos;
    return videos.filter((video) => [video.title, video.description, video.youtube_id, categoryById.get(video.category_id)?.title].some((value) => String(value ?? '').toLowerCase().includes(needle)));
  }, [categoryById, query, videos]);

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
  }, editingCategory ? 'Category updated.' : 'Category added.');

  const saveVideo = () => runSave(async () => {
    const youtubeId = videoForm.youtube_id || extractYoutubeId(videoForm.youtube_url);
    const payload = { ...videoForm, youtube_id: youtubeId, thumbnail_url: videoForm.thumbnail_url || youtubeThumbnailUrl(youtubeId) };
    if (editingVideo) await updateVideo(editingVideo, payload);
    else await createVideo(payload);
    setEditingVideo(null);
  }, editingVideo ? 'Video updated.' : 'Video added.');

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
    await addVideoToPlaylist(todaysPlaylist.id, selectedVideoId, todaysMappings.length + 1);
    const video = videos.find((item) => item.id === selectedVideoId);
    if (video && !video.is_todays_learning) await updateVideo(video.id, { ...video, is_todays_learning: true });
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
    { key: 'categories', label: 'Categories', icon: Layers3 },
    { key: 'videos', label: 'Videos', icon: Film },
    { key: 'playlists', label: 'Playlists', icon: ListVideo },
  ];

  return (
    <div className="min-w-0 space-y-5 pb-24">
      <div className="rounded-lg border border-white/70 bg-gradient-to-br from-white via-blue-50 to-violet-50 p-4 shadow-card sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-violet-500">Admin Tools</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-950">Video Library</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-600">Manage TV app categories, approved YouTube videos, and the Today's Learning playlist.</p>
          </div>
          <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-violet-100 bg-white px-4 text-sm font-bold text-violet-700 shadow-sm transition hover:bg-violet-50 active:scale-95" onClick={load} disabled={loading}>
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border border-violet-100 bg-white/80 p-3"><p className="text-[11px] font-bold uppercase text-slate-400">Categories</p><p className="mt-1 text-2xl font-bold text-violet-700">{categories.length}</p></div>
          <div className="rounded-lg border border-blue-100 bg-white/80 p-3"><p className="text-[11px] font-bold uppercase text-slate-400">Videos</p><p className="mt-1 text-2xl font-bold text-blue-700">{videos.length}</p></div>
          <div className="rounded-lg border border-emerald-100 bg-white/80 p-3"><p className="text-[11px] font-bold uppercase text-slate-400">Today's Learning</p><p className="mt-1 text-2xl font-bold text-emerald-700">{todaysMappings.length}</p></div>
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
          <CategoryForm value={categoryForm} saving={saving} editing={Boolean(editingCategory)} onChange={setCategoryForm} onSubmit={saveCategory} onCancel={() => setEditingCategory(null)} />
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
                  <span className="text-xs font-bold text-slate-400">Sort {category.sort_order}</span>
                  <div className="flex gap-1">
                    <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" aria-label={`Edit ${category.title}`} onClick={() => { setEditingCategory(category.id); setCategoryForm({ title: category.title, description: category.description ?? '', sort_order: category.sort_order, active: category.active }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Edit3 size={16} /></button>
                    <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${category.title}`} onClick={() => window.confirm(`Delete ${category.title}? Linked videos will also be deleted by the database cascade.`) && void runSave(() => deleteCategory(category.id), 'Category deleted.')}><Trash2 size={16} /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {categories.length === 0 && <EmptyPanel icon={Layers3} title="No categories yet" description="Add a category before creating approved videos." />}
        </div>
      ) : tab === 'videos' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-bold text-slate-700">Approved videos</p>
            <div className="relative w-full sm:w-80">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input className={`${inputClass} pl-9`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search videos" />
            </div>
          </div>
          <VideoForm value={videoForm} categories={categories} saving={saving} editing={Boolean(editingVideo)} onChange={setVideoForm} onSubmit={saveVideo} onCancel={() => setEditingVideo(null)} />
          <div className="grid gap-3 lg:grid-cols-2">
            {filteredVideos.map((video) => (
              <div key={video.id} className="grid gap-3 rounded-lg border border-blue-100 bg-white p-3 shadow-card transition hover:-translate-y-0.5 hover:shadow-card-hover sm:grid-cols-[132px_1fr]">
                <div className="aspect-video overflow-hidden rounded-lg bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={video.thumbnail_url || youtubeThumbnailUrl(video.youtube_id)} alt="" className="h-full w-full object-cover" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-950">{video.title}</h3>
                      <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{video.description || 'No description yet.'}</p>
                    </div>
                    <StatusPill active={video.active && video.is_approved}>{video.active && video.is_approved ? 'Live' : 'Off'}</StatusPill>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px] font-bold text-slate-500">
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">{categoryById.get(video.category_id)?.title ?? 'No category'}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1">{durationLabel(video.duration_seconds)}</span>
                    {video.is_todays_learning && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">Today's Learning</span>}
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <span className="truncate text-xs font-bold text-slate-400">{video.youtube_id}</span>
                    <div className="flex gap-1">
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-600" aria-label={`Edit ${video.title}`} onClick={() => { setEditingVideo(video.id); setVideoForm({ ...video, description: video.description ?? '' }); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><Edit3 size={16} /></button>
                      <button className="min-h-10 rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600" aria-label={`Delete ${video.title}`} onClick={() => window.confirm(`Delete ${video.title}?`) && void runSave(() => deleteVideo(video.id), 'Video deleted.')}><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          {filteredVideos.length === 0 && <EmptyPanel icon={Film} title="No videos found" description="Add a video or clear the search filter." />}
        </div>
      ) : (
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
              <h2 className="text-lg font-bold text-slate-950">Today's Learning</h2>
              <p className="mt-1 text-sm text-slate-500">Choose the videos and order sent to the TV app daily playlist.</p>
            </div>
            {!todaysPlaylist ? (
              <button className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-95" onClick={createTodaysPlaylist}><Plus size={16} />Create Today's Learning playlist</button>
            ) : (
              <>
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <select className={inputClass} value={selectedVideoId} onChange={(event) => setSelectedVideoId(event.target.value)}>
                    <option value="">Select a video to add</option>
                    {videos.filter((video) => !todaysVideoIds.has(video.id)).map((video) => <option key={video.id} value={video.id}>{video.title}</option>)}
                  </select>
                  <button className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-bold text-white transition hover:bg-emerald-700 active:scale-95 disabled:opacity-60" disabled={!selectedVideoId || saving} onClick={addSelectedVideo}><Plus size={16} />Add</button>
                </div>
                <div className="space-y-2">
                  {todaysVideos.map((video, index) => (
                    <div key={video.id} className="flex items-center gap-2 rounded-lg border border-white bg-white/90 p-2 shadow-sm">
                      <GripVertical size={16} className="hidden shrink-0 text-slate-300 sm:block" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">{index + 1}. {video.title}</p>
                        <p className="text-[11px] font-semibold text-slate-400">{durationLabel(video.duration_seconds)}</p>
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
      )}

      <div className="rounded-lg border border-cyan-100 bg-cyan-50/80 p-4 text-xs leading-5 text-cyan-900">
        <div className="flex items-start gap-2">
          <CheckCircle2 size={16} className="mt-0.5 shrink-0" />
          <p><span className="font-bold">Database note:</span> this dashboard uses the existing Supabase client and writes only to the `ul_` video-library tables.</p>
        </div>
      </div>
    </div>
  );
}
