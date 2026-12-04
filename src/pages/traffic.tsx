import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Card } from '@/components/ui/form'
import { Button } from '@/components/ui/button'
import { api } from '@/lib/api'
import { PageHeader, PageLoading } from './shared'

type Row = { labels: string[]; visitors: number; sessions: number; views: number }
type Traffic = { configured: false } | {
  configured: true; data: Record<string, Row[]>; limited: boolean; timeZone?: string; updatedAt: string
}

const sections = [
  ['daily', 'Daily traffic'], ['pages', 'Visited pages'], ['acquisition', 'Traffic sources and channels'],
  ['countries', 'Countries'], ['bangladesh', 'Bangladesh regions and cities'], ['devices', 'Devices'],
] as const
const format = new Intl.NumberFormat()
const dayLabel = (date: string) => /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}` : date

export default function TrafficPage() {
  const [days, setDays] = useState(30)
  const report = useQuery({
    queryKey: ['traffic', days],
    queryFn: async ({ signal }) => (await api.get<Traffic>('/admin/traffic', { days }, signal)).data,
    staleTime: 300_000,
    retry: false,
    placeholderData: keepPreviousData,
  })
  const result = report.data
  const total = result?.configured ? result.data.totals?.[0] : undefined
  return <div className="space-y-5">
    <div className="flex flex-wrap justify-between gap-3">
      <PageHeader title="Website traffic" description="Consented visits to tracked public pages." />
      <div className="flex items-start gap-2">
        {([7, 30, 90] as const).map((range) => <Button key={range} variant={range === days ? 'default' : 'outline'} aria-pressed={range === days} onClick={() => setDays(range)}>{range} days</Button>)}
      </div>
    </div>
    {report.isPending && <PageLoading label="Loading traffic" />}
    {report.isError && <Card className="p-4">
      <p role="alert">Traffic could not be refreshed.{result?.configured ? ' Showing the previous report.' : ''}</p>
      <Button variant="outline" className="mt-2" onClick={() => void report.refetch()}>Try again</Button>
    </Card>}
    {result && !result.configured && <Card className="p-5"><p className="font-semibold">Connect Google Analytics</p><p className="text-sm text-muted-foreground">Configure the GA4 property and read-only service account on the server to view traffic.</p></Card>}
    {result?.configured && <div className="space-y-5" aria-busy={report.isFetching}>
      {report.isPlaceholderData && <p role="status" className="text-sm text-muted-foreground">Loading the selected date range…</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        {([['Active visitors', total?.visitors], ['Sessions', total?.sessions], ['Page views', total?.views]] as const).map(([label, count]) => <Card key={label} className="p-4"><p className="text-sm text-muted-foreground">{label}</p><p className="text-2xl font-bold">{format.format(count ?? 0)}</p></Card>)}
      </div>
      <p className="text-sm text-muted-foreground">Updated {new Date(result.updatedAt).toLocaleString()}.{result.timeZone && ` Daily reporting uses ${result.timeZone}.`} {result.limited && 'Google withheld some low-volume data.'}</p>
      <div className="grid gap-4 xl:grid-cols-2">
        {sections.map(([key, title]) => {
          const rows = result.data[key] ?? []
          return <Card key={key} className="min-w-0 p-4">
            <h2 className="mb-3 font-semibold">{title}</h2>
            {key === 'bangladesh' && <p className="mb-3 text-sm text-muted-foreground">Google estimates region and city. Coverage varies by location.</p>}
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">No data in this period.</p> : <div className="max-h-96 overflow-auto">
              <table aria-label={title} className="w-full text-sm">
                <thead className="sticky top-0 bg-card"><tr><th scope="col" className="p-2 text-left">{key === 'daily' ? 'Date' : 'Name'}</th><th scope="col" className="p-2 text-right">Visitors</th><th scope="col" className="p-2 text-right">Views</th></tr></thead>
                <tbody>{rows.map(({ labels, visitors, views }) => <tr className="border-t" key={JSON.stringify(labels)}><th scope="row" className="break-all p-2 text-left font-normal">{key === 'daily' ? dayLabel(labels[0] ?? '') : labels.join(' · ')}</th><td className="p-2 text-right tabular-nums">{format.format(visitors)}</td><td className="p-2 text-right tabular-nums">{format.format(views)}</td></tr>)}</tbody>
              </table>
            </div>}
          </Card>
        })}
      </div>
    </div>}
  </div>
}
