import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, BadgeCheck, Loader2 } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuth } from '@/auth/use-auth'
import { Badge, StatusBadge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ReasonDialog } from '@/components/ui/dialog'
import { Input, Label } from '@/components/ui/form'
import { Card } from '@/components/ui/form'
import { Select } from '@/components/ui/select'
import { useAction } from '@/lib/queries'
import { ago, fmtDateTime, humanize } from '@/lib/format'
import { AVATAR, COVER, THUMB, mediaUrl } from '@/lib/media-url'
import { PageHeader } from '@/pages/shared'
import type { UserRow } from '@/pages/users'

interface Detail extends UserRow {
  birthYear: number | null
  avatarUrl: string | null
  authAccounts: Array<{ provider: string }>
  captainRating: { average: number; count: number }
  recruiter: { id: string; type: string; organization: string | null; verifiedBadge: boolean; logoUrl?: string | null; district?: { nameEn: string } | null } | null
  playerProfile: {
    id: string; location: string; isVisible: boolean; hiddenByAdmin: boolean; verifiedBadge: boolean; avgRating: number; ratingCount: number; noShowCount: number
    coverUrl: string | null
    media: Array<{ id: string; type: 'PHOTO' | 'VIDEO_LINK'; url: string; thumbnailUrl: string | null; caption: string | null; videoId: string | null; sportId: number | null }>
    sports: Array<{ id: string; sportName: string; positions: string[]; headline: string | null; experienceYears: number | null; avgRating: number; ratingCount: number; hiddenByAdmin: boolean; stats: Record<string, number> | null }>
  } | null
  recentRequests: Array<{ id: string; sport: string; venue: string; matchAt: string; status: string; applicationsCount: number }>
  recentApplications: Array<{ id: string; sport: string; venue: string; status: string; createdAt: string }>
  counts: Record<string, number>
  reportsAgainst: Array<{ id: string; reason: string; status: string; reporterName: string; createdAt: string }>
  auditHistory: Array<{ id: string; action: string; reason: string | null; createdAt: string }>
}

type Dialog = 'suspend' | 'unsuspend' | 'ban' | 'delete' | 'role' | 'credits' | 'reset' | null
type MediaTarget = { kind: 'avatar' | 'cover' | 'logo' } | { kind: 'media'; id: string; label: string } | null

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <Card className="p-5"><h2 className="mb-3 text-sm font-semibold">{title}</h2>{children}</Card>
)
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted-foreground">{children}</p>

interface RatingRow { id: string; direction: string; raterId: string; rateeId: string; noShow: boolean; overall: number | null; comment: string | null; reply: string | null; revealedAt: string | null; hiddenByAdminAt: string | null; dispute: { id: string; status: string } | null; createdAt: string }

/** Everything this person gave and received, including hidden and not-yet-revealed ratings. */
function RatingHistory({ userId }: { userId: string }) {
  const q = useQuery({ queryKey: ['user-ratings', userId], queryFn: async () => (await api.get<RatingRow[]>(`/admin/users/${userId}/ratings`)).data })
  return (
    <Card className="p-5">
      <h2 className="mb-3 text-sm font-semibold">Rating history</h2>
      {q.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : q.error ? <p className="text-sm text-destructive">Couldn’t load ratings.</p> : (q.data ?? []).length === 0 ? <p className="text-sm text-muted-foreground">No ratings given or received yet.</p> : (
        <ul className="divide-y text-sm">
          {q.data!.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>{r.rateeId === userId ? 'Received' : 'Gave'} · {r.noShow ? 'no-show strike' : `${r.overall?.toFixed(1)}★`}{r.comment ? ` · “${r.comment}”` : ''}{r.reply ? ` · reply: “${r.reply}”` : ''}</span>
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                {!r.revealedAt && <Badge>Hidden until revealed</Badge>}{r.hiddenByAdminAt && <Badge>Removed by admin</Badge>}{r.dispute && <StatusBadge status={r.dispute.status} />}{ago(r.createdAt)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

export default function UserDetailPage() {
  const { id = '' } = useParams()
  const { can } = useAuth()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [days, setDays] = useState('')
  const [role, setRole] = useState<'PLAYER' | 'RECRUITER'>('RECRUITER')
  const [delta, setDelta] = useState('10')
  const [profileVisibility, setProfileVisibility] = useState<'hide' | 'unhide' | null>(null)
  const [mediaTarget, setMediaTarget] = useState<MediaTarget>(null)

  const { data: u, isPending, error } = useQuery({ queryKey: ['user', id], queryFn: async () => (await api.get<Detail>(`/admin/users/${id}`)).data })
  const refresh = [['user', id], ['paged']]
  const updateProfileVisibility = useAction(({ profileId, action, reason }: { profileId: string; action: 'hide' | 'unhide'; reason: string }) =>
    api.post(`/admin/players/${encodeURIComponent(profileId)}/${action}`, reason ? { reason } : {}),
    { success: 'Player profile visibility updated', invalidate: [...refresh, ['stats']] },
  )
  const base = `/admin/users/${id}`
  const suspend = useAction((reason: string) => api.post(`${base}/suspend`, { reason }), { success: 'Account suspended', invalidate: refresh })
  const unsuspend = useAction((reason: string) => api.post(`${base}/unsuspend`, reason ? { reason } : {}), { success: 'Suspension lifted', invalidate: refresh })
  const ban = useAction((v: { reason: string; durationDays?: number }) => api.post(`${base}/ban`, v), { success: 'Account banned', invalidate: refresh })
  const del = useAction((reason: string) => api.delete(base, { reason }), { success: 'Account deleted', invalidate: refresh })
  const changeRole = useAction((v: { role: string; reason: string }) => api.put(`${base}/role`, v), { success: 'Role changed', invalidate: refresh })
  const credits = useAction((v: { delta: number; reason: string }) => api.post(`${base}/credits`, v), { success: (r) => `Balance is now ${(r as { data: { balance: number } }).data.balance}`, invalidate: refresh })
  const removeMedia = useAction((v: { target: NonNullable<MediaTarget>; reason: string }) => api.delete(v.target.kind === 'media' ? `${base}/media/${v.target.id}` : `${base}/${v.target.kind}`, { reason: v.reason }), { success: 'Removed. The file is deleted and the action is in the audit log.', invalidate: refresh })
  const reset = useAction(() => api.post(`${base}/reset-sessions`), { success: 'Signed out of every device', invalidate: refresh })

  if (isPending) return <div className="grid min-h-[40vh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
  if (error || !u) return <p className="text-sm text-destructive">{(error as Error | null)?.message ?? 'User not found.'}</p>
  const isAdmin = u.role === 'ADMIN'
  const close = () => setDialog(null)

  return (
    <div className="animate-fade-up space-y-5">
      <Link to="/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" />All users</Link>
      <PageHeader title={u.name} description={[u.email, u.phone].filter(Boolean).join(' · ') || undefined} />

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <Badge tone="primary">{humanize(u.role)}</Badge><StatusBadge status={u.status} />
        {u.isVerified && <Badge tone="success"><BadgeCheck className="h-3 w-3" />Verified</Badge>}
        <span className="text-xs text-muted-foreground">Joined {fmtDateTime(u.createdAt)} · sign-in: {u.authAccounts.map((a) => humanize(a.provider)).join(', ') || '—'}</span>
        {!isAdmin && u.status !== 'DELETED' && (
          <div className="ml-auto flex flex-wrap gap-2">
            {can('users.suspend') && (u.status === 'SUSPENDED' ? <Button variant="outline" size="sm" onClick={() => setDialog('unsuspend')}>Lift suspension</Button> : <Button variant="outline" size="sm" onClick={() => setDialog('suspend')}>Suspend</Button>)}
            {can('users.ban') && <Button variant="outline" size="sm" onClick={() => setDialog('ban')}>Ban</Button>}
            {can('users.reset_sessions') && <Button variant="outline" size="sm" onClick={() => setDialog('reset')}>Sign out everywhere</Button>}
            {can('users.change_role') && <Button variant="outline" size="sm" onClick={() => { setRole(u.role === 'PLAYER' ? 'RECRUITER' : 'PLAYER'); setDialog('role') }}>Change role</Button>}
            {can('credits.grant') && <Button variant="outline" size="sm" onClick={() => setDialog('credits')}>Credits</Button>}
            {can('users.delete') && <Button variant="destructive" size="sm" onClick={() => setDialog('delete')}>Delete</Button>}
          </div>
        )}
        {isAdmin && <p className="ml-auto text-xs text-muted-foreground">Admin accounts can’t be moderated here.</p>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {Object.entries(u.counts).map(([k, v]) => <Card key={k} className="p-4"><p className="text-2xl font-bold">{v}</p><p className="text-xs text-muted-foreground">{humanize(k.replace(/([A-Z])/g, '_$1'))}</p></Card>)}
      </div>

      {u.recruiter && (
        <Section title="Recruiter">
          {u.recruiter.logoUrl && (
            <div className="mb-3 flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(u.recruiter.logoUrl, AVATAR)} alt="Organisation logo" className="h-16 w-16 rounded-lg border object-cover" />
              {can('profiles.moderate') && <Button variant="outline" size="sm" onClick={() => setMediaTarget({ kind: 'logo' })}>Remove logo</Button>}
            </div>
          )}
          <p className="text-sm"><span className="font-medium">{u.recruiter.organization ?? 'Independent'}</span> · {humanize(u.recruiter.type)} {u.recruiter.verifiedBadge ? <Badge tone="success" className="ml-1">Verified</Badge> : <Badge className="ml-1">Not verified</Badge>}</p>
        </Section>
      )}

      {(u.avatarUrl || u.playerProfile) && (
        <Section title="Pictures">
          <div className="space-y-4">
            {u.playerProfile?.coverUrl && (
              <div className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={mediaUrl(u.playerProfile.coverUrl, COVER)} alt="Cover" className="aspect-[3/1] w-full rounded-lg object-cover" />
                {can('profiles.moderate') && <Button variant="destructive" size="sm" className="absolute right-2 top-2" onClick={() => setMediaTarget({ kind: 'cover' })}>Remove cover</Button>}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              {u.avatarUrl ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mediaUrl(u.avatarUrl, AVATAR)} alt="Avatar" className="h-16 w-16 rounded-full object-cover" />
                  {can('profiles.moderate') && <Button variant="outline" size="sm" onClick={() => setMediaTarget({ kind: 'avatar' })}>Remove avatar</Button>}
                </>
              ) : <Empty>No avatar.</Empty>}
            </div>
            {(u.playerProfile?.media.length ?? 0) > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6" aria-label="Gallery">
                {u.playerProfile!.media.map((m) => (
                  <li key={m.id} className="space-y-1">
                    <a href={m.url} target="_blank" rel="noreferrer" className="relative block aspect-square overflow-hidden rounded-lg bg-muted">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={m.type === 'PHOTO' ? mediaUrl(m.thumbnailUrl ?? m.url, THUMB) : (m.thumbnailUrl ?? undefined)} alt={m.caption ?? ''} className="h-full w-full object-cover" />
                      {m.type === 'VIDEO_LINK' && <span className="absolute inset-0 grid place-items-center bg-black/30 text-xs font-semibold text-white">YouTube</span>}
                    </a>
                    {m.caption && <p className="truncate text-xs text-muted-foreground">{m.caption}</p>}
                    {can('profiles.moderate') && <Button variant="outline" size="sm" className="w-full" onClick={() => setMediaTarget({ kind: 'media', id: m.id, label: m.type === 'PHOTO' ? 'photo' : 'video' })}>Remove</Button>}
                  </li>
                ))}
              </ul>
            ) : <Empty>No gallery photos or videos.</Empty>}
          </div>
        </Section>
      )}

      {u.playerProfile && (
        <Section title="Player profile">
          {can('profiles.moderate') && <Button variant="outline" size="sm" className="mb-3" onClick={() => setProfileVisibility(u.playerProfile!.hiddenByAdmin ? 'unhide' : 'hide')}>
            {u.playerProfile.hiddenByAdmin ? 'Remove admin hide' : 'Hide player profile'}
          </Button>}
          <p className="mb-3 text-sm text-muted-foreground">{u.playerProfile.location} · ★ {u.playerProfile.avgRating.toFixed(1)} ({u.playerProfile.ratingCount}) · {u.playerProfile.noShowCount} no-shows {u.playerProfile.hiddenByAdmin && <Badge tone="danger" className="ml-1">Hidden by admin</Badge>}</p>
          <div className="space-y-2">
            {u.playerProfile.sports.map((s) => (
              <div key={s.id} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{s.sportName} <span className="font-normal text-muted-foreground">· {s.positions.join(', ')}{s.experienceYears != null ? ` · ${s.experienceYears} yrs` : ''}</span> {s.hiddenByAdmin && <Badge tone="danger">Hidden</Badge>}</p>
                {s.headline && <p className="text-muted-foreground">{s.headline}</p>}
                {s.stats && <p className="mt-1 text-xs text-muted-foreground">{Object.entries(s.stats).map(([k, v]) => `${humanize(k.replace(/([A-Z])/g, '_$1'))}: ${v}`).join(' · ')}</p>}
              </div>
            ))}
            {u.playerProfile.sports.length === 0 && <Empty>No sport profiles yet.</Empty>}
          </div>
        </Section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Section title="Recent requests">
          {u.recentRequests.length === 0 ? <Empty>None.</Empty> : <ul className="divide-y text-sm">{u.recentRequests.map((r) => <li key={r.id} className="flex items-center justify-between gap-2 py-2"><span>{r.sport} · {r.venue}<span className="block text-xs text-muted-foreground">{fmtDateTime(r.matchAt)} · {r.applicationsCount} applied</span></span><StatusBadge status={r.status} /></li>)}</ul>}
        </Section>
        <Section title="Recent applications">
          {u.recentApplications.length === 0 ? <Empty>None.</Empty> : <ul className="divide-y text-sm">{u.recentApplications.map((a) => <li key={a.id} className="flex items-center justify-between gap-2 py-2"><span>{a.sport} · {a.venue}<span className="block text-xs text-muted-foreground">{ago(a.createdAt)}</span></span><StatusBadge status={a.status} /></li>)}</ul>}
        </Section>
        <Section title="Reports against this account">
          {u.reportsAgainst.length === 0 ? <Empty>None.</Empty> : <ul className="divide-y text-sm">{u.reportsAgainst.map((r) => <li key={r.id} className="flex items-center justify-between gap-2 py-2"><span>{humanize(r.reason)}<span className="block text-xs text-muted-foreground">by {r.reporterName} · {ago(r.createdAt)}</span></span><StatusBadge status={r.status} /></li>)}</ul>}
        </Section>
        <Section title="Admin history">
          {u.auditHistory.length === 0 ? <Empty>No admin actions on this account.</Empty> : <ul className="divide-y text-sm">{u.auditHistory.map((a) => <li key={a.id} className="py-2"><span className="font-medium">{humanize(a.action)}</span> <span className="text-xs text-muted-foreground">· {ago(a.createdAt)}</span>{a.reason && <span className="block text-xs text-muted-foreground">{a.reason}</span>}</li>)}</ul>}
        </Section>
      </div>

      {u.playerProfile && profileVisibility && (
        <ReasonDialog
          open onClose={() => setProfileVisibility(null)}
          title={profileVisibility === 'hide' ? 'Hide this player profile?' : 'Remove the admin hide?'}
          description={profileVisibility === 'hide' ? 'The player profile is removed from public discovery. The reason is recorded in the audit log.' : 'The player’s own visibility settings will apply again.'}
          required={profileVisibility === 'hide'} destructive={profileVisibility === 'hide'}
          confirmLabel={profileVisibility === 'hide' ? 'Hide profile' : 'Remove admin hide'}
          onConfirm={(reason) => updateProfileVisibility.mutateAsync({ profileId: u.playerProfile!.id, action: profileVisibility, reason })}
        />
      )}
      <ReasonDialog
        open={mediaTarget !== null} onClose={() => setMediaTarget(null)} title={mediaTarget?.kind === 'media' ? `Remove this ${mediaTarget.label}?` : `Remove the ${mediaTarget?.kind ?? ''}?`}
        description="The file is deleted from storage and the owner's profile loses it. The reason is saved in the audit log." confirmLabel="Remove" destructive
        onConfirm={(reason) => removeMedia.mutateAsync({ target: mediaTarget!, reason })}
      />
      <ReasonDialog open={dialog === 'suspend'} onClose={close} title={`Suspend ${u.name}?`} description="They're signed out and can't sign back in. Their upcoming requests are cancelled and the people affected are told." confirmLabel="Suspend" destructive onConfirm={(reason) => suspend.mutateAsync(reason)} />
      <ReasonDialog open={dialog === 'unsuspend'} onClose={close} title={`Lift ${u.name}'s suspension?`} required={false} confirmLabel="Lift suspension" onConfirm={(reason) => unsuspend.mutateAsync(reason)} />
      <ReasonDialog
        open={dialog === 'ban'} onClose={close} title={`Ban ${u.name}?`} description="Stronger than a suspension. Leave the duration empty for a permanent ban." confirmLabel="Ban" destructive
        extra={<div><Label htmlFor="days">Duration in days (optional)</Label><Input id="days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} className="mt-1" /></div>}
        onConfirm={(reason) => ban.mutateAsync({ reason, durationDays: days ? Number(days) : undefined })}
      />
      <RatingHistory userId={u.id} />

      <ReasonDialog open={dialog === 'delete'} onClose={close} title={`Delete ${u.name}?`} description="Anonymises the account and removes it from the app. This can't be undone." confirmLabel="Delete account" destructive onConfirm={(reason) => del.mutateAsync(reason)} />
      <ReasonDialog open={dialog === 'reset'} onClose={close} title={`Sign ${u.name} out everywhere?`} description="Every device is signed out; they can sign back in." required={false} confirmLabel="Sign out" onConfirm={() => reset.mutateAsync(undefined)} />
      <ReasonDialog
        open={dialog === 'role'} onClose={close} title="Change role" description="Switch between player and recruiter. Their data is kept; a player switched to recruiter drops out of search." confirmLabel="Change role"
        extra={<div><Label htmlFor="role">New role</Label><Select id="role" value={role} onChange={(e) => setRole(e.target.value as 'PLAYER' | 'RECRUITER')} className="mt-1 w-full"><option value="PLAYER">Player</option><option value="RECRUITER">Recruiter</option></Select></div>}
        onConfirm={(reason) => changeRole.mutateAsync({ role, reason })}
      />
      <ReasonDialog
        open={dialog === 'credits'} onClose={close} title="Add or remove credits" description="Positive adds credits (support, promotions); negative takes them back. A balance can't go below zero." confirmLabel="Apply"
        extra={<div><Label htmlFor="delta">Amount</Label><Input id="delta" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} className="mt-1" /></div>}
        onConfirm={(reason) => credits.mutateAsync({ delta: Number(delta), reason })}
      />
    </div>
  )
}
