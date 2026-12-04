import { Link, useSearchParams } from 'react-router-dom'
import { FilterSelect, Toolbar } from '@/components/data/filters'
import { PagedTable, type Column } from '@/components/data/paged-table'
import { StatusBadge } from '@/components/ui/badge'
import { useAuth } from '@/auth/use-auth'
import { fmtDateTime, fmtMoney } from '@/lib/format'
import { usePaged } from '@/lib/queries'
import { PageHeader } from './shared'

interface Application {
  id: string
  player: { id: string; name: string }
  sport: string
  district: string
  matchAt: string
  proposedRate: number | null
  status: string
  createdAt: string
}

const statuses = [['', 'All statuses'], ['PENDING', 'Pending'], ['ACCEPTED', 'Accepted'], ['REJECTED', 'Rejected'], ['WITHDRAWN', 'Withdrawn']] as [string, string][]

export default function ApplicationsPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const requestId = params.get('requestId')?.slice(0, 40)
  const status = statuses.find(([value]) => value === params.get('status'))?.[0] ?? ''
  const list = usePaged<Application>('/admin/applications', { requestId, status })
  const applicant = (a: Application) => can('users.view') ? <Link className="font-medium hover:underline" to={`/users/${a.player.id}`}>{a.player.name}</Link> : a.player.name
  const columns: Column<Application>[] = [
    { header: 'Applicant', cell: applicant },
    { header: 'Match', cell: (a) => <div><p className="font-medium">{a.sport} · {a.district}</p><p className="text-xs text-muted-foreground">{fmtDateTime(a.matchAt)}</p></div> },
    { header: 'Status', cell: (a) => <StatusBadge status={a.status} /> },
    { header: 'Proposed pay', cell: (a) => fmtMoney(a.proposedRate) },
    { header: 'Applied', cell: (a) => fmtDateTime(a.createdAt) },
  ]

  return (
    <div className="animate-fade-up">
      <PageHeader title="Applications" description="Review applicants, match details, and application status." />
      <Toolbar>
        <FilterSelect label="Status" value={status} onChange={(value) => {
          setParams((current) => {
            const next = new URLSearchParams(current)
            if (value) next.set('status', value)
            else next.delete('status')
            return next
          })
        }} options={statuses} />
        {requestId && <Link className="self-center text-sm font-medium text-primary underline" to="/applications">Show applications for all requests</Link>}
      </Toolbar>
      <PagedTable columns={columns} items={list.items} loading={list.loading} fetching={list.fetching} error={list.error} hasMore={!!list.hasMore} loadingMore={list.loadingMore} onLoadMore={list.loadMore} onRetry={list.reload} empty="No applications match these filters."
        renderMobile={(a) => <div className="space-y-2 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-medium">{applicant(a)}</span><StatusBadge status={a.status} /></div>
          <p>{a.sport} · {a.district}</p>
          <p className="text-xs text-muted-foreground">Match {fmtDateTime(a.matchAt)} · Applied {fmtDateTime(a.createdAt)}</p>
          {a.proposedRate != null && <p className="text-xs text-muted-foreground">Proposed pay {fmtMoney(a.proposedRate)}</p>}
        </div>} />
    </div>
  )
}
