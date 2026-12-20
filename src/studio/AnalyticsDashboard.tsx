import { memo, useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, FileText, Heart, Users } from 'lucide-react';
import type { SubmissionRow, WaitlistEntry } from './types';
import type { EditorialBoardMemberRow } from '../lib/editorialBoardData';
import type { MagazineEditionRow } from '../lib/magazineEditions';
import { fetchPublishedShowcase, type PublishedWork } from '../lib/publishedShowcase';
import { getStatusStyle } from './helpers';

interface AnalyticsDashboardProps {
  submissions: SubmissionRow[];
  waitlistEntries: WaitlistEntry[];
  boardMembers: EditorialBoardMemberRow[];
  editions: MagazineEditionRow[];
}

interface BarDatum {
  label: string;
  count: number;
  pct: number;
  color: string;
}

const DONUT_COLORS: Record<string, string> = {
  Received: '#8B1E24',
  Pending: '#8B1E24',
  Read: '#0F766E',
  'Under Review': '#0369A1',
  Edited: '#7E22CE',
  Reviewed: '#B45309',
  Accepted: '#15803D',
  'Revision Needed': '#C2410C',
  'Needs Revision': '#C2410C',
  Published: '#166534',
  Rejected: '#6B7280',
};

const SHORT_CATEGORY = (raw: string): string => {
  const clean = (raw || 'Unspecified').trim();
  return clean.replace(/\s*\([^)]*\)\s*/g, '').trim() || clean;
};

const AnalyticsDashboard = memo(function AnalyticsDashboard({
  submissions,
  waitlistEntries,
  boardMembers,
  editions,
}: AnalyticsDashboardProps) {
  const [hoveredDay, setHoveredDay] = useState<{ label: string; count: number; iso: string } | null>(null);
  const [leaderboard, setLeaderboard] = useState<PublishedWork[]>([]);

  useEffect(() => {
    let active = true;
    fetchPublishedShowcase().then((items) => {
      if (!active) return;
      const sorted = [...items]
        .sort((a, b) => b.applause_count - a.applause_count)
        .slice(0, 10);
      setLeaderboard(sorted);
    });
    return () => {
      active = false;
    };
  }, []);

  const metrics = useMemo(() => {
    const total = submissions.length;
    const norm = (s: string | null | undefined) => (s || 'Received').trim().toLowerCase();

    const acceptedOrPublished = submissions.filter((s) => {
      const st = norm(s.status);
      return st === 'accepted' || st === 'published' || st === 'reviewed';
    }).length;
    const published = submissions.filter((s) => norm(s.status) === 'published').length;
    const pendingReview = submissions.filter((s) => {
      const st = norm(s.status);
      return st === 'received' || st === 'pending' || st === 'read' || st === 'under review';
    }).length;

    const acceptanceRate = total > 0 ? Math.round((acceptedOrPublished / total) * 100) : 0;

    // Status distribution
    const statusCounts = new Map<string, number>();
    for (const s of submissions) {
      const label = (s.status || 'Received').trim();
      statusCounts.set(label, (statusCounts.get(label) || 0) + 1);
    }
    const statusBars: BarDatum[] = Array.from(statusCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
        color: DONUT_COLORS[label] || getStatusStyle(label).color || '#5C0F1B',
      }));

    // Category / submission_type breakdown
    const catCounts = new Map<string, number>();
    for (const s of submissions) {
      const label = SHORT_CATEGORY(s.submission_type || s.submission_category || 'Unspecified');
      catCounts.set(label, (catCounts.get(label) || 0) + 1);
    }
    const categoryBars: BarDatum[] = Array.from(catCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([label, count], idx) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
        color: idx % 2 === 0 ? '#5C0F1B' : '#B68621',
      }));

    // Department / Semester / Role breakdown (handles optional department/branch gracefully)
    const groupCounts = new Map<string, number>();
    for (const s of submissions) {
      const record = s as unknown as Record<string, unknown>;
      const dept =
        typeof record.department === 'string' && record.department.trim()
          ? record.department.trim()
          : typeof record.branch === 'string' && record.branch.trim()
            ? record.branch.trim()
            : '';
      const sem =
        (s.semester_class || '').trim() ||
        (typeof record.semester === 'string' ? record.semester.trim() : '') ||
        (typeof record.year === 'string' ? record.year.trim() : '') ||
        (s.designation || '').trim();
      const label = dept && sem ? `${dept} • ${sem}` : dept || sem || 'Unspecified';
      groupCounts.set(label, (groupCounts.get(label) || 0) + 1);
    }
    const branchBars: BarDatum[] = Array.from(groupCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([label, count]) => ({
        label,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
        color: '#8B1E24',
      }));

    // 14-day timeline anchored on latest submission date (or today if within last 14d)
    const dayMap = new Map<string, number>();
    let latestMs = Date.now();
    for (const s of submissions) {
      if (!s.created_at) continue;
      const dt = new Date(s.created_at);
      if (Number.isNaN(dt.getTime())) continue;
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      dayMap.set(iso, (dayMap.get(iso) || 0) + 1);
    }

    // If all submissions are older than 14 days, anchor timeline to the most recent submission
    const now = new Date();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const hasRecent = Array.from(dayMap.keys()).some((k) => {
      const diff = (new Date(todayKey).getTime() - new Date(k).getTime()) / 86400000;
      return diff >= 0 && diff <= 13;
    });
    if (!hasRecent && dayMap.size > 0) {
      const sortedKeys = Array.from(dayMap.keys()).sort();
      latestMs = new Date(`${sortedKeys[sortedKeys.length - 1]}T12:00:00`).getTime();
    }

    const timeline: Array<{ iso: string; label: string; count: number }> = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(latestMs - i * 86400000);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      timeline.push({ iso, label, count: dayMap.get(iso) || 0 });
    }
    const timelineMax = Math.max(1, ...timeline.map((t) => t.count));

    return {
      total,
      acceptanceRate,
      acceptedOrPublished,
      published,
      pendingReview,
      statusBars,
      categoryBars,
      branchBars,
      timeline,
      timelineMax,
    };
  }, [submissions]);

  // SVG Donut calculation
  const donutSegments = useMemo(() => {
    const r = 64;
    const circumference = 2 * Math.PI * r;
    if (metrics.total === 0) return [];
    let offset = 0;
    return metrics.statusBars.map((bar) => {
      const frac = bar.count / metrics.total;
      const dash = frac * circumference;
      const seg = {
        ...bar,
        dash,
        gap: Math.max(0, circumference - dash),
        offset,
      };
      offset += dash;
      return seg;
    });
  }, [metrics.statusBars, metrics.total]);

  const kpis = [
    {
      label: 'TOTAL SUBMISSIONS',
      value: String(metrics.total),
      sub: `${metrics.published} published`,
      icon: FileText,
      color: 'var(--sx-text)',
    },
    {
      label: 'ACCEPTANCE RATE',
      value: `${metrics.acceptanceRate}%`,
      sub: `${metrics.acceptedOrPublished} reviewed / published`,
      icon: CheckCircle2,
      color: '#15803D',
    },
    {
      label: 'PENDING REVIEW',
      value: String(metrics.pendingReview),
      sub: 'Awaiting editorial decision',
      icon: Clock,
      color: '#9A7428',
    },
    {
      label: 'PUBLISHED',
      value: String(metrics.published),
      sub: 'Ready for edition print',
      icon: BarChart3,
      color: '#5C0F1B',
    },
    {
      label: 'WAITLIST SIGNUPS',
      value: String(waitlistEntries.length),
      sub: `${boardMembers.length} board • ${editions.length} editions`,
      icon: Users,
      color: 'var(--sx-accent)',
    },
  ];

  return (
    <div style={{ flex: 1, overflowY: 'auto', padding: '26px 30px' }} className="sx2-fade">
      <div style={{ marginBottom: '20px' }}>
        <span className="sx2-kicker">EDITORIAL INTELLIGENCE • LIVE SNAPSHOT</span>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: '30px', margin: '4px 0 6px' }}>
          Editorial Analytics
        </h1>
        <p className="sx2-muted" style={{ margin: 0, fontSize: '13px', maxWidth: '600px' }}>
          Real-time submission volume, acceptance funnel, category balance, and audience waitlist metrics computed instantaneously from Studio data.
        </p>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: '12px',
          maxWidth: '1120px',
          marginBottom: '20px',
        }}
      >
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="sx2-panel"
              style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '6px' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '9.5px', fontWeight: 800, letterSpacing: '0.14em', color: 'var(--sx-muted)' }}>
                  {kpi.label}
                </span>
                <Icon size={15} style={{ color: '#C8A24A', flexShrink: 0 }} />
              </div>
              <div
                style={{
                  fontFamily: "'Playfair Display', serif",
                  fontSize: '30px',
                  fontWeight: 700,
                  lineHeight: 1.05,
                  color: kpi.color,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                {kpi.value}
              </div>
              <div className="sx2-muted" style={{ fontSize: '11.5px' }}>
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Status Donut + Daily Timeline */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: '16px',
          maxWidth: '1120px',
          marginBottom: '20px',
        }}
      >
        <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <span className="sx2-kicker">STATUS FUNNEL &amp; BREAKDOWN</span>
          {metrics.total === 0 ? (
            <div className="sx2-muted" style={{ padding: '28px 0', textAlign: 'center', fontSize: '13px' }}>
              No submissions yet to chart.
            </div>
          ) : (
            <div style={{ display: 'flex', gap: '20px', alignItems: 'center', flexWrap: 'wrap' }}>
              <svg width="164" height="164" viewBox="0 0 164 164" style={{ flexShrink: 0 }} role="img" aria-label="Submission status breakdown chart">
                <circle
                  cx="82"
                  cy="82"
                  r="64"
                  fill="none"
                  stroke="rgba(184,134,34,0.16)"
                  strokeWidth="22"
                />
                {donutSegments.map((seg) => (
                  <circle
                    key={seg.label}
                    cx="82"
                    cy="82"
                    r="64"
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="22"
                    strokeDasharray={`${seg.dash} ${seg.gap}`}
                    strokeDashoffset={-seg.offset}
                    transform="rotate(-90 82 82)"
                  />
                ))}
                <text
                  x="82"
                  y="79"
                  textAnchor="middle"
                  style={{
                    fontFamily: "'Playfair Display', serif",
                    fontSize: '26px',
                    fontWeight: 700,
                    fill: 'var(--sx-text)',
                  }}
                >
                  {metrics.total}
                </text>
                <text
                  x="82"
                  y="97"
                  textAnchor="middle"
                  style={{
                    fontSize: '9px',
                    fontWeight: 800,
                    letterSpacing: '0.14em',
                    fill: 'var(--sx-muted)',
                  }}
                >
                  ENTRIES
                </text>
              </svg>

              <div style={{ flex: '1 1 160px', display: 'flex', flexDirection: 'column', gap: '9px', minWidth: 0 }}>
                {metrics.statusBars.map((bar) => (
                  <div key={bar.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px', marginBottom: '3px' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: 600 }}>
                        <i style={{ width: '9px', height: '9px', borderRadius: '50%', background: bar.color, display: 'inline-block', flexShrink: 0 }} />
                        {bar.label}
                      </span>
                      <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {bar.count} ({bar.pct}%)
                      </strong>
                    </div>
                    <div style={{ height: '6px', borderRadius: '999px', background: 'var(--sx-bg)', overflow: 'hidden' }}>
                      <div style={{ width: `${bar.pct}%`, height: '100%', background: bar.color, borderRadius: '999px' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span className="sx2-kicker">SUBMISSION TIMELINE (14-DAY WINDOW)</span>
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--sx-accent)', fontVariantNumeric: 'tabular-nums' }}>
              {hoveredDay
                ? `${hoveredDay.label}: ${hoveredDay.count} ${hoveredDay.count === 1 ? 'entry' : 'entries'}`
                : 'Hover bar for details'}
            </span>
          </div>

          {metrics.total === 0 ? (
            <div className="sx2-muted" style={{ padding: '28px 0', textAlign: 'center', fontSize: '13px' }}>
              Daily submission activity will appear here once entries arrive.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <svg width="100%" height="184" viewBox="0 0 460 184" preserveAspectRatio="none" role="img" aria-label="14-day submission timeline">
                {/* Horizontal guide lines */}
                {[0, 0.5, 1].map((frac) => {
                  const y = 148 - frac * 124;
                  return (
                    <line
                      key={frac}
                      x1="10"
                      y1={y}
                      x2="450"
                      y2={y}
                      stroke="rgba(184,134,34,0.22)"
                      strokeDasharray={frac === 0 ? undefined : '3 3'}
                    />
                  );
                })}
                {metrics.timeline.map((day, idx) => {
                  const slotW = 440 / metrics.timeline.length;
                  const barW = Math.max(12, slotW - 10);
                  const barH = day.count > 0 ? Math.max(8, (day.count / metrics.timelineMax) * 124) : 2;
                  const x = 10 + idx * slotW + (slotW - barW) / 2;
                  const y = 148 - barH;
                  const isHovered = hoveredDay?.iso === day.iso;
                  return (
                    <g
                      key={day.iso}
                      style={{ cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredDay(day)}
                      onMouseLeave={() => setHoveredDay(null)}
                    >
                      <rect
                        x={x}
                        y={y}
                        width={barW}
                        height={barH}
                        rx="4"
                        fill={day.count === 0 ? 'rgba(184,134,34,0.18)' : isHovered ? '#C8A24A' : '#5C0F1B'}
                      >
                        <title>{`${day.label}: ${day.count} submission(s)`}</title>
                      </rect>
                      {idx % 2 === 0 && (
                        <text
                          x={x + barW / 2}
                          y="168"
                          textAnchor="middle"
                          style={{ fontSize: '9px', fill: 'var(--sx-muted)', fontWeight: 600 }}
                        >
                          {day.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>
      </div>

      {/* Category & Department/Semester Breakdowns */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: '16px',
          maxWidth: '1120px',
        }}
      >
        <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
          <span className="sx2-kicker">CATEGORY / FORMAT BREAKDOWN</span>
          {metrics.categoryBars.length === 0 ? (
            <div className="sx2-muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '13px' }}>
              No category data yet.
            </div>
          ) : (
            metrics.categoryBars.map((bar) => (
              <div key={bar.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px', marginBottom: '3px' }}>
                  <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {bar.label}
                  </span>
                  <strong style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    {bar.count} ({bar.pct}%)
                  </strong>
                </div>
                <div style={{ height: '7px', borderRadius: '999px', background: 'var(--sx-bg)', overflow: 'hidden' }}>
                  <div style={{ width: `${bar.pct}%`, height: '100%', background: bar.color, borderRadius: '999px' }} />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="sx2-panel" style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
          <span className="sx2-kicker">DEPARTMENT / SEMESTER BREAKDOWN</span>
          {metrics.branchBars.length === 0 ? (
            <div className="sx2-muted" style={{ padding: '20px 0', textAlign: 'center', fontSize: '13px' }}>
              No semester/branch data yet.
            </div>
          ) : (
            metrics.branchBars.map((bar) => (
              <div key={bar.label}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', gap: '8px', marginBottom: '3px' }}>
                  <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {bar.label}
                  </span>
                  <strong style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums' }}>
                    {bar.count} ({bar.pct}%)
                  </strong>
                </div>
                <div style={{ height: '7px', borderRadius: '999px', background: 'var(--sx-bg)', overflow: 'hidden' }}>
                  <div style={{ width: `${bar.pct}%`, height: '100%', background: bar.color, borderRadius: '999px' }} />
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Reader's Choice Leaderboard (Top 10) */}
      <div className="sx2-panel" style={{ maxWidth: '1120px', marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span className="sx2-kicker">READER&apos;S CHOICE LEADERBOARD (TOP 10)</span>
          <Heart size={14} style={{ color: '#8B1E24' }} />
        </div>
        {leaderboard.length === 0 ? (
          <div className="sx2-muted" style={{ padding: '18px 0', textAlign: 'center', fontSize: '13px' }}>
            No published works with reader appreciation votes yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
            {leaderboard.map((item, idx) => {
              const title = (item.edited_content || item.title_description || '').split('\n')[0] || item.submission_type;
              return (
                <div
                  key={item.reference_id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid var(--sx-border)',
                    background: 'var(--sx-panel-solid)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '10px',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#9A7428' }}>
                      #{idx + 1} • {item.reference_id}
                    </div>
                    <div style={{ fontWeight: 700, fontSize: '13px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {title}
                    </div>
                    <div className="sx2-muted" style={{ fontSize: '11px' }}>
                      {item.full_name}
                    </div>
                  </div>
                  <span style={{ fontWeight: 800, fontSize: '12px', color: '#5C0F1B', background: 'rgba(200,162,74,0.18)', padding: '4px 9px', borderRadius: '999px', flexShrink: 0 }}>
                    ♥ {item.applause_count}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
});

export default AnalyticsDashboard;
