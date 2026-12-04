import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BadgeCheck, CalendarCheck, Image as ImageIcon, Inbox, RefreshCw, CreditCard, Flag, Loader2, MessagesSquare, UserCheck, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/auth/use-auth'
import { Card } from '@/components/ui/form'
import { Button } from '@/components/ui/button'
import { ago, fmtNumber, humanize } from '@/lib/format'
import { fmtBytes } from '@/lib/media-url'
import { PageHeader } from '@/pages/shared'

interface Stats {
  summary: {
    play: { freeToday: number; openJoinGamesOpen: number; attendedLast30Days: number; noShowsLast30Days: number; gameChatMessagesLast7Days: number }
    users: { total: number; byRole: Record<string, number>; signupsToday: number; signupsLast7Days: number; signupsLast30Days: number }
    players: { totalProfiles: number; verifiedProfiles: number; hiddenByAdmin: number }
    recruiters: { totalProfiles: number; verifiedProfiles: number }
    requests: { total: number; byStatus: Record<string, number> }
    applications: { total: number; byStatus: Record<string, number> }
    moderation: { openReports: number; actionsLast24h: number; pendingVerifications: number; pendingPayments: number }
  }
  charts: {
    signupsTrend: Array<{ date: string; total: number; players: number; recruiters: number }>
    activityTrend: Array<{ date: string; requests: number; applications: number }>
    sportsDistribution: Array<{ sportId: number; nameEn: string; count: number }>
    topDistricts: Array<{ id: number; nameEn: string; players: number; recruiters: number; requests: number }>
  }
  recentActivity: {
    recentActions: Array<{ id: string; action: string; targetType: string; reason: string | null; createdAt: string }>
    recentSignups: Array<{ id: string; name: string; email: string | null; role: string; createdAt: string }>
    recentReports: Array<{ id: string; targetType: string; reason: string; reporter: string; createdAt: string }>
  }
}

/** A hand-drawn trend line: no chart library for one small picture. */
function Trend({ values, label }: { values: number[]; label: string }) {
  const max = Math.max(1, ...values)
  const w = 240
  const h = 56
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * w},${h - 4 - (v / max) * (h - 8)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full" role="img" aria-label={label}>
      <polyline points={pts} fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function Tile({ icon: Icon, label, value, to, attention }: { icon: LucideIcon; label: string; value: number | string; to?: string; attention?: boolean }) {
  const body = (
    <Card className={`flex items-center gap-4 p-4 transition-shadow ${to ? 'hover:shadow-md' : ''} ${attention ? 'ring-2 ring-primary/40' : ''}`}>
      <div className={`grid h-11 w-11 place-items-center rounded-xl ${attention ? 'bg-primary text-primary-foreground' : 'bg-accent text-primary'}`}><Icon className="h-5 w-5" /></div>
      <div>
        <p className="text-2xl font-bold leading-none">{typeof value === 'number' ? fmtNumber(value) : value}</p>
        <p className="mt-1 text-xs text-muted-foreground">{label}</p>
      </div>
    </Card>
  )
  return to ? <Link to={to} className="block">{body}</Link> : body
}

export function DashboardHome() {
  const { user, can } = useAuth()
  const media = useQuery({ queryKey: ['media-usage'], queryFn: async () => (await api.get<{ provider: string; usedBytes?: number; quotaBytes?: number; files?: number }>('/admin/media/usage')).data, refetchInterval: 300_000, retry: false })
  const [days, setDays] = useState<7 | 30 | 90>(30)
  const { data, isPending, isFetching, error, refetch, dataUpdatedAt } = useQuery({ queryKey: ['stats', days], queryFn: async () => (await api.get<Stats>('/admin/stats', { days })).data, refetchInterval: 60_000, placeholderData: (prev) => prev })

  if (isPending) return <div role="status" className="flex min-h-[40vh] items-center justify-center gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-primary" /> Loading dashboard…</div>
  if (!data) return <Card className="space-y-3 p-6">
    <h1 className="text-lg font-semibold">Dashboard unavailable</h1>
    <p role="alert" className="text-sm text-destructive">{error?.message ?? 'Could not load the overview.'}</p>
    <Button variant="outline" onClick={() => void refetch()}>Try again</Button>
  </Card>
  const { summary: s, charts: c, recentActivity: r } = data
  const usage = media.data
  const waiting = (can('verifications.review') ? s.moderation.pendingVerifications : 0)
    + (can('payments.review') ? s.moderation.pendingPayments : 0)
    + (can('reports.view') ? s.moderation.openReports : 0)
  const periodSignups = c.signupsTrend.reduce((total, day) => total + day.total, 0)

  return (
    <div className="animate-fade-up space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-x-5 gap-y-2">
        <PageHeader title="Operations overview" description={`Welcome back, ${user?.name.split(' ')[0] ?? 'admin'}. ${waiting > 0 ? `${fmtNumber(waiting)} pending review.` : 'Your review queue is clear.'}`} />
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">Updated {ago(new Date(dataUpdatedAt).toISOString())}</span>
          <Button variant="outline" size="sm" disabled={isFetching} onClick={() => { void refetch(); void media.refetch() }}>
            <RefreshCw className={`size-3.5 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>
      {error && <p role="status" className="rounded-lg border bg-card p-3 text-sm text-muted-foreground">Refresh failed. Showing the last available data.</p>}

      <section aria-label="Waiting for review" className="grid gap-3 sm:grid-cols-3">
        {can('verifications.review') && <Tile icon={BadgeCheck} label="Verifications to review" value={s.moderation.pendingVerifications} to="/verifications" attention={s.moderation.pendingVerifications > 0} />}
        {can('payments.review') && <Tile icon={CreditCard} label="Payments to confirm" value={s.moderation.pendingPayments} to="/payments" attention={s.moderation.pendingPayments > 0} />}
        {can('reports.view') && <Tile icon={Flag} label="Open reports" value={s.moderation.openReports} to="/reports" attention={s.moderation.openReports > 0} />}
      </section>

      <section aria-label="Platform" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={Users} label={`Accounts (${fmtNumber(s.users.byRole.PLAYER ?? 0)} players · ${fmtNumber(s.users.byRole.RECRUITER ?? 0)} recruiters)`} value={s.users.total} to={can('users.view') ? '/users' : undefined} />
        <Tile icon={UserPlus} label="Sign-ups, last 7 days" value={s.users.signupsLast7Days} />
        <Tile icon={BadgeCheck} label={`Verified players (of ${fmtNumber(s.players.totalProfiles)})`} value={s.players.verifiedProfiles} />
        <Tile icon={BadgeCheck} label={`Verified recruiters (of ${fmtNumber(s.recruiters.totalProfiles)})`} value={s.recruiters.verifiedProfiles} />
      </section>

      <section aria-label="Casual play" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile icon={UserCheck} label="Players free to play right now" value={s.play.freeToday} />
        <Tile icon={CalendarCheck} label="Open-join games waiting for players" value={s.play.openJoinGamesOpen} />
        <Tile icon={UserCheck} label={`Attendance marked, last 30 days (${fmtNumber(s.play.noShowsLast30Days)} no-shows)`} value={s.play.attendedLast30Days + s.play.noShowsLast30Days} />
        <Tile icon={MessagesSquare} label="Game-chat messages, last 7 days" value={s.play.gameChatMessagesLast7Days} />
        <Tile icon={Inbox} label="Match applications" value={s.applications.total} to={can('requests.view') ? '/applications' : undefined} />
        {media.isError && <Tile icon={ImageIcon} label="Media storage could not be loaded" value="Unavailable" />}
        {usage && usage.provider !== 'none' && <Tile icon={ImageIcon} label={`Media storage (${fmtNumber(usage.files ?? 0)} files, quota ${fmtBytes(usage.quotaBytes ?? 0)})`} value={fmtBytes(usage.usedBytes ?? 0)} />}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Activity trends</h2>
        <div role="group" aria-label="Trend date range" className="flex flex-wrap gap-1 rounded-lg border bg-card p-1">
          {([7, 30, 90] as const).map((d) => (
            <button key={d} type="button" aria-pressed={days === d} onClick={() => setDays(d)} className={`rounded-md px-3 py-1.5 text-xs font-medium ${days === d ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}>Last {d} days</button>
          ))}
        </div>
      </div>
      <section className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Sign-ups, last {days} days</h2>
          {c.signupsTrend.every((d) => d.total === 0) ? <p className="py-6 text-sm text-muted-foreground">No data yet for this period.</p> : <Trend values={c.signupsTrend.map((d) => d.total)} label="Sign-ups per day" />}
          <p className="text-xs text-muted-foreground">{fmtNumber(periodSignups)} new accounts in this period · {fmtNumber(s.users.signupsToday)} today</p>
        </Card>
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Requests and applications</h2>
          {c.activityTrend.every((d) => d.requests + d.applications === 0) ? <p className="py-6 text-sm text-muted-foreground">No data yet for this period.</p> : <Trend values={c.activityTrend.map((d) => d.requests + d.applications)} label="Requests and applications per day" />}
          <p className="text-xs text-muted-foreground">{fmtNumber(s.requests.total)} requests · {fmtNumber(s.applications.total)} applications · {fmtNumber(s.requests.byStatus.OPEN ?? 0)} open now</p>
        </Card>
      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Sport profiles by sport</h2>
          <ul className="space-y-2 text-sm">
            {c.sportsDistribution.length === 0 && <li className="text-muted-foreground">None yet.</li>}
            {c.sportsDistribution.map((d) => (
              <li key={d.sportId} className="flex justify-between"><span>{d.nameEn}</span><span className="font-medium">{fmtNumber(d.count)}</span></li>
            ))}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">Busiest districts</h2>
          <ul className="space-y-2 text-sm">
            {c.topDistricts.slice(0, 6).map((d) => (
              <li key={d.id} className="flex justify-between"><span>{d.nameEn}</span><span className="text-muted-foreground">{d.players} players · {d.requests} requests</span></li>
            ))}
            {c.topDistricts.length === 0 && <li className="text-muted-foreground">None yet.</li>}
          </ul>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-semibold">New accounts</h2>
          <ul className="space-y-2 text-sm">
            {r.recentSignups.map((u) => (
              <li key={u.id} className="flex items-center justify-between gap-2">
                {can('users.view') ? <Link to={`/users/${u.id}`} className="truncate font-medium hover:underline">{u.name}</Link> : <span className="truncate font-medium">{u.name}</span>}
                <span className="shrink-0 text-xs text-muted-foreground">{humanize(u.role)} · {ago(u.createdAt)}</span>
              </li>
            ))}
            {r.recentSignups.length === 0 && <li className="text-muted-foreground">None yet.</li>}
          </ul>
        </Card>
      </section>

      {can('audit.view') && (
        <Card className="p-5">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold">Recent admin activity</h2><Link to="/audit" className="text-xs text-primary hover:underline">See all</Link></div>
          <ul className="divide-y text-sm">
            {r.recentActions.length === 0 && <li className="py-2 text-muted-foreground">No actions yet.</li>}
            {r.recentActions.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><span className="font-medium">{humanize(a.action)}</span> <span className="text-muted-foreground">on {humanize(a.targetType)}{a.reason ? ` — ${a.reason}` : ''}</span></span>
                <span className="text-xs text-muted-foreground">{ago(a.createdAt)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
