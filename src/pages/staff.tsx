import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@/lib/api'
import { useAction } from '@/lib/queries'
import { Button } from '@/components/ui/button'
import { Card, Input } from '@/components/ui/form'
import { PageHeader, PageLoading } from './shared'

const CAPABILITIES = {
  'dashboard.view': 'Operations overview', 'traffic.view': 'Traffic analytics', 'users.view': 'User directory',
  'users.suspend': 'Suspend users', 'profiles.view': 'Read sport profiles', 'profiles.moderate': 'Moderate sport profiles',
  'requests.view': 'Read matches and applications', 'requests.moderate': 'Moderate matches',
  'reports.view': 'Read reports and ratings', 'reports.resolve': 'Resolve reports and ratings', 'audit.view': 'Audit log',
  'recruiters.view': 'Recruiter directory', 'verifications.review': 'Review verifications', 'payments.review': 'Review payments',
  'config.sports': 'Manage sports', 'config.locations': 'Manage locations', 'config.flags': 'Manage flags and view health',
}
type Capability = keyof typeof CAPABILITIES
type Role = 'ADMIN' | 'MODERATOR' | 'CUSTOM'
type Staff = { id: string; email: string; name: string; staffRole: Role; staffPermissions: Capability[] }

export default function StaffPage() {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('MODERATOR')
  const [permissions, setPermissions] = useState<Capability[]>([])
  const [revokeEmail, setRevokeEmail] = useState<string | null>(null)
  const query = useQuery({ queryKey: ['staff'], queryFn: async ({ signal }) => (await api.get<Staff[]>('/admin/staff', {}, signal)).data })
  const save = useAction(() => api.put('/admin/staff', { email, access: { role, permissions } }), { success: 'Staff access saved', invalidate: [['staff']] })
  const revoke = useAction((target: string) => api.delete('/admin/staff', { email: target }), { success: 'Staff access revoked', invalidate: [['staff']] })
  return <div className="animate-fade-up space-y-4">
    <PageHeader title="Staff access" description="Grant dashboard access to a verified PlayerHaat account with a password." />
    <Card className="p-5">
      <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); save.mutate() }}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">Account email<Input type="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label className="grid gap-1 text-sm font-medium">Staff role<select className="h-10 rounded-md border bg-background px-3" value={role} onChange={(event) => setRole(event.target.value as Role)}><option value="MODERATOR">Moderator</option><option value="ADMIN">Admin</option><option value="CUSTOM">Custom</option></select></label>
        </div>
        {role === 'CUSTOM' && <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 font-semibold">Permissions</legend>
          {(Object.entries(CAPABILITIES) as [Capability, string][]).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={permissions.includes(key)} onChange={(event) => setPermissions((previous) => event.target.checked ? [...previous, key] : previous.filter((item) => item !== key))} />{label}
          </label>)}
        </fieldset>}
        <p className="text-sm text-muted-foreground">Staff accounts use the dashboard and must set up 2FA. Saving access signs the account out of its current sessions.</p>
        <Button type="submit" disabled={save.isPending || (role === 'CUSTOM' && !permissions.length)}>Save staff access</Button>
      </form>
    </Card>
    {query.isPending ? <PageLoading label="Loading staff" /> : query.isError ? <Button variant="outline" onClick={() => void query.refetch()}>Retry loading staff</Button> : <Card className="divide-y px-5">
      {query.data?.length === 0 && <p className="py-4 text-sm text-muted-foreground">No delegated staff yet.</p>}
      {query.data?.map((person) => <div className="flex flex-wrap items-center justify-between gap-3 py-3" key={person.id}>
        <div><p className="font-semibold">{person.name}</p><p className="text-sm text-muted-foreground">{person.email} · {person.staffRole}</p></div>
        <div className="flex gap-2"><Button variant="outline" onClick={() => { setEmail(person.email); setRole(person.staffRole); setPermissions(person.staffPermissions); window.scrollTo({ top: 0, behavior: 'instant' }) }}>Edit</Button>
          {revokeEmail === person.email ? <><Button variant="outline" onClick={() => setRevokeEmail(null)}>Cancel</Button><Button disabled={revoke.isPending} onClick={() => revoke.mutate(person.email, { onSuccess: () => setRevokeEmail(null) })}>Confirm revoke</Button></> : <Button variant="outline" onClick={() => setRevokeEmail(person.email)}>Revoke</Button>}</div>
      </div>)}
    </Card>}
  </div>
}
