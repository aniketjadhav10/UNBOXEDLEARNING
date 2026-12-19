// ============================================================
// HierarchicalCard — Generic card for Subjects, Topics, Tasks, Activities
// ============================================================
import { Edit2, MoreVertical, Trash2, Calendar, ChevronDown, ChevronUp } from 'lucide-react';
import { useState } from 'react';

type Accent = 'violet' | 'blue' | 'emerald' | 'amber' | 'rose' | 'cyan';
type StatusTone = 'scheduled' | 'inProgress' | 'backlog' | 'mastered' | 'neutral';

interface HierarchicalCardProps {
  title: string;
  subtitle?: string;
  description?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  progress?: number;
  progressColor?: string;
  statusHighlight?: 'scheduled' | 'completed' | 'default';
  accent?: Accent;
  statusItems?: { label: string; value: React.ReactNode; tone?: StatusTone; icon?: React.ReactNode }[];
  bottomProgressBar?: { current: number; total: number; colorClass: string };
  footerItems?: { label: string; value: React.ReactNode; icon?: React.ReactNode }[];
  onEdit?: () => void;
  onDelete?: () => void;
  onSchedule?: () => void;
  onAssign?: () => void;
  assignLabel?: string;
  expandableContent?: React.ReactNode;
  onClick?: () => void;
}

const ACCENT_STYLES: Record<Accent, { shell: string; icon: string; rail: string; progress: string }> = {
  violet: {
    shell: 'from-violet-50/90 via-white to-white',
    icon: 'bg-violet-100 text-violet-700 ring-violet-200',
    rail: 'bg-violet-500',
    progress: 'from-violet-500 to-fuchsia-500',
  },
  blue: {
    shell: 'from-blue-50/90 via-white to-white',
    icon: 'bg-blue-100 text-blue-700 ring-blue-200',
    rail: 'bg-blue-500',
    progress: 'from-blue-500 to-cyan-500',
  },
  emerald: {
    shell: 'from-emerald-50/90 via-white to-white',
    icon: 'bg-emerald-100 text-emerald-700 ring-emerald-200',
    rail: 'bg-emerald-500',
    progress: 'from-emerald-500 to-teal-500',
  },
  amber: {
    shell: 'from-amber-50/90 via-white to-white',
    icon: 'bg-amber-100 text-amber-700 ring-amber-200',
    rail: 'bg-amber-500',
    progress: 'from-amber-500 to-orange-500',
  },
  rose: {
    shell: 'from-rose-50/90 via-white to-white',
    icon: 'bg-rose-100 text-rose-700 ring-rose-200',
    rail: 'bg-rose-500',
    progress: 'from-rose-500 to-pink-500',
  },
  cyan: {
    shell: 'from-cyan-50/90 via-white to-white',
    icon: 'bg-cyan-100 text-cyan-700 ring-cyan-200',
    rail: 'bg-cyan-500',
    progress: 'from-cyan-500 to-sky-500',
  },
};

const STATUS_STYLES: Record<StatusTone, string> = {
  scheduled: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
  inProgress: 'bg-blue-50 text-blue-700 ring-blue-100',
  backlog: 'bg-amber-50 text-amber-700 ring-amber-100',
  mastered: 'bg-violet-50 text-violet-700 ring-violet-100',
  neutral: 'bg-gray-50 text-gray-600 ring-gray-100',
};

export function HierarchicalCard({
  title,
  subtitle,
  description,
  icon,
  badge,
  progress,
  progressColor,
  statusHighlight = 'default',
  accent = 'violet',
  statusItems,
  bottomProgressBar,
  footerItems,
  onEdit,
  onDelete,
  onSchedule,
  onAssign,
  assignLabel = 'Assign',
  expandableContent,
  onClick,
}: HierarchicalCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const accentStyle = ACCENT_STYLES[accent];
  const resolvedProgressColor = progressColor ?? accentStyle.progress;
  const hoverCursor = onClick ? 'cursor-pointer' : '';

  let statusClasses = 'border border-gray-100 shadow-sm hover:shadow-lg';
  if (statusHighlight === 'scheduled') {
    statusClasses = 'border border-emerald-100 shadow-md hover:shadow-lg';
  } else if (statusHighlight === 'completed') {
    statusClasses = 'border border-violet-100 shadow-sm hover:shadow-md';
  }

  return (
    <div
      className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br ${accentStyle.shell} ${statusClasses} ${hoverCursor} flex min-h-[13.5rem] flex-col transition-all duration-300 hover:-translate-y-0.5`}
      onClick={onClick}
    >
      <div className={`absolute inset-y-0 left-0 w-1 ${accentStyle.rail}`} />

      <div className="flex items-start justify-between gap-2.5 p-3.5 pb-2.5 pl-5">
        <div className="flex min-w-0 gap-3">
          {icon && (
            <div className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl text-base shadow-sm ring-1 ${accentStyle.icon}`}>
              {icon}
            </div>
          )}
          <div className="min-w-0 pt-0.5">
            <div className="flex flex-wrap items-start gap-1.5">
              <h3 className="line-clamp-2 text-[13px] font-bold leading-tight text-gray-950">
                {title}
              </h3>
              {badge}
            </div>
            {subtitle && <p className="mt-0.5 text-[11px] font-bold text-violet-500">{subtitle}</p>}
          </div>
        </div>

        <div className="relative flex flex-shrink-0 items-center gap-1" onClick={(e) => e.stopPropagation()}>
          {onAssign && (
            <button
              onClick={onAssign}
              title={assignLabel}
              className="flex min-h-7 items-center gap-1 rounded-lg bg-emerald-600 px-2 text-[9px] font-black uppercase tracking-wider text-white shadow-sm transition-all hover:bg-emerald-700 active:scale-95"
            >
              {assignLabel}
            </button>
          )}

          {onSchedule && (
            <button
              onClick={onSchedule}
              title="Schedule"
              className="flex min-h-7 items-center gap-1 rounded-lg bg-white/85 px-2 text-[9px] font-black uppercase tracking-wider text-emerald-700 shadow-sm ring-1 ring-emerald-100 transition-colors hover:bg-emerald-50"
              aria-label="Schedule"
            >
              <Calendar size={12} className="stroke-[2.5]" />
              Schedule
            </button>
          )}

          {(onEdit || onDelete) && (
            <div className="relative">
              <button
                onClick={() => setMenuOpen(!menuOpen)}
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/75 text-gray-400 shadow-sm ring-1 ring-gray-100 transition-colors hover:bg-white hover:text-gray-900"
                aria-label="More actions"
              >
                <MoreVertical size={16} />
              </button>

              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-20 mt-1 w-32 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg animate-fade-in">

                    {onEdit && (
                      <button
                        onClick={() => { onEdit(); setMenuOpen(false); }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-gray-600 transition-colors hover:bg-violet-50 hover:text-violet-700"
                      >
                        <Edit2 size={12} /> Edit
                      </button>
                    )}
                    {onDelete && (
                      <button
                        onClick={() => { onDelete(); setMenuOpen(false); }}
                        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-xs font-semibold text-red-500 transition-colors hover:bg-red-50"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {description && (
        <div className="px-5 pb-2.5">
          <p className="line-clamp-2 text-[11px] leading-relaxed text-gray-500">
            {description}
          </p>
        </div>
      )}

      {statusItems && statusItems.length > 0 && (
        <div className="px-5 pb-2.5">
          <div className="grid grid-cols-2 gap-1">
            {statusItems.map((item, idx) => (
              <div key={idx} className={`flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[9px] font-black ring-1 ${STATUS_STYLES[item.tone ?? 'neutral']}`}>
                {item.icon && <span className="flex-shrink-0 opacity-80">{item.icon}</span>}
                <span className="truncate uppercase tracking-wide">{item.label}</span>
                <span className="ml-auto text-[11px]">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex-1" />

      {progress !== undefined && (
        <div className="px-5 pb-2.5 space-y-1">
          <div className="flex items-center justify-between text-[10px] font-black">
            <span className="uppercase tracking-wider text-gray-400">Mastery</span>
            <span className="text-gray-800">{progress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-gray-100">
            <div
              className={`h-full bg-gradient-to-r ${resolvedProgressColor} transition-all duration-700`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {footerItems && footerItems.length > 0 && (
        <div className="grid grid-cols-2 gap-px border-t border-white/70 bg-white/45 sm:grid-cols-3">
          {footerItems.map((item, idx) => (
            <div key={idx} className="flex min-w-0 items-center gap-1.5 bg-white/45 px-2.5 py-1.5">
              {item.icon && <div className="text-gray-400">{item.icon}</div>}
              <div className="min-w-0">
                <span className="block text-[9px] font-black uppercase leading-none tracking-wide text-gray-400">
                  {item.label}
                </span>
                {typeof item.value === 'string' || typeof item.value === 'number' ? (
                  <span className="block truncate text-[11px] font-black text-gray-800">
                    {item.value}
                  </span>
                ) : (
                  item.value
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-violet-600/0 transition-colors duration-300 group-hover:bg-violet-600/[0.02]" />

      {bottomProgressBar && (
        <div className="mt-auto flex h-1.5 w-full gap-0.5 bg-white">
          {Array.from({ length: bottomProgressBar.total }).map((_, i) => (
            <div
              key={i}
              className={`h-full flex-1 ${
                i < bottomProgressBar.current ? bottomProgressBar.colorClass : 'bg-gray-100'
              }`}
            />
          ))}
        </div>
      )}

      {expandableContent && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setIsExpanded(!isExpanded);
          }}
          className="flex w-full items-center justify-center border-t border-white/70 bg-white/45 py-2 text-gray-400 transition-colors hover:bg-violet-50/60 hover:text-violet-600"
        >
          {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      )}

      {expandableContent && isExpanded && (
        <div className="border-t border-white/70 bg-white/55 px-4 py-3 animate-fade-in" onClick={(e) => e.stopPropagation()}>
          {expandableContent}
        </div>
      )}
    </div>
  );
}
