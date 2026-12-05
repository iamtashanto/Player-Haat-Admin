import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Download, RefreshCw } from 'lucide-react'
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
  ['channels', 'Channels'], ['acquisition', 'Traffic sources'], ['referrals', 'Referral sources'], ['campaigns', 'UTM campaigns'], ['mediums', 'UTM mediums'], ['landing', 'Landing pages'], ['pages', 'Top pages'],
  ['countries', 'Countries'], ['bangladesh', 'Bangladesh regions and cities'], ['devices', 'Devices'], ['browsers', 'Browsers'], ['systems', 'Operating systems'],
] as const
const format = new Intl.NumberFormat()
const dayLabel = (date: string) => /^\d{8}$/.test(date) ? `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}` : date

function chartDays(daily: Row[], updatedAt: string, timeZone: string | undefined, days: number) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: timeZone ?? 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(new Date(updatedAt))
  const date = (type: string) => Number(parts.find((part) => part.type === type)?.value)
  const lastDay = Date.UTC(date('year'), date('month') - 1, date('day'))
  const reported = new Map(daily.map((row) => [row.labels[0], row.views]))
  return Array.from({ length: days }, (_, index) => {
    const label = new Date(lastDay - (days - index - 1) * 86_400_000).toISOString().slice(0, 10)
    return { label, views: reported.get(label.replaceAll('-', '')) }
  })
}

function downloadReport(data: Record<string, Row[]>, days: number) {
  const cell = (value: string | number) => {
    const text = String(value)
    const trimmed = text.trimStart()
    const formula = /^[=+@-]/.test(trimmed) || trimmed.charCodeAt(0) < 32 || /^[\t\r\n]/.test(text)
    const literal = formula ? `'${text}` : text
    return `"${literal.replaceAll('"', '""')}"`
  }
  const rows = [['Section', 'Label', 'Active visitors', 'Sessions', 'Page views'], ...Object.entries(data).flatMap(([section, items]) =>
    items.map((row) => [section, row.labels.join(' · '), row.visitors, row.sessions, row.views]))]
  const url = URL.createObjectURL(new Blob([rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `playerhaat-traffic-${days}d.csv`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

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
  const daily = result?.configured ? result.data.daily ?? [] : []
  const peak = Math.max(1, ...daily.map((row) => row.views))
  const timeline = result?.configured ? chartDays(daily, result.updatedAt, result.timeZone, days) : []
  return <div className="space-y-5">
    <div className="flex flex-wrap justify-between gap-3">
      <PageHeader title="Website traffic" description="Consented visits to tracked public pages." />
      <div className="flex flex-wrap items-start gap-2">
        {([7, 30, 90] as const).map((range) => <Button key={range} variant={range === days ? 'default' : 'outline'} aria-pressed={range === days} onClick={() => setDays(range)}>{range} days</Button>)}
        <Button variant="outline" disabled={report.isFetching} onClick={() => void report.refetch()}><RefreshCw className="size-4" />Refresh</Button>
        <Button variant="outline" disabled={!result?.configured || report.isPlaceholderData} onClick={() => { if (result?.configured) downloadReport(result.data, days) }}><Download className="size-4" />Export CSV</Button>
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
      <Card className="space-y-3 p-4">
        <h2 className="font-semibold">Traffic trend</h2>
        {daily.length === 0 ? <p className="text-sm text-muted-foreground">No daily data in this period.</p> : <>
          <div aria-hidden className="flex h-32 items-end gap-0.5 rounded-lg bg-muted/40 px-2 pt-2">
            {timeline.map(({ label, views }) => <div key={label} title={`${label} · ${views === undefined ? 'No reported views' : `${format.format(views)} views`}`} className={views ? "min-w-0 flex-1 rounded-t bg-primary" : "min-w-0 flex-1 rounded-t bg-muted-foreground/25"} style={{ height: views ? `${100 * views / peak}%` : 2 }} />)}
          </div>
          <div className="flex justify-between text-xs text-muted-foreground"><span>{timeline[0]?.label}</span><span>{timeline.at(-1)?.label}</span></div>
          <details className="text-sm"><summary className="cursor-pointer font-medium text-primary">View daily data</summary>
            <table className="mt-2 w-full text-left"><thead><tr><th>Date</th><th>Visitors</th><th>Sessions</th><th>Views</th></tr></thead>
              <tbody>{daily.map((row) => <tr className="border-t" key={row.labels[0]}><th scope="row" className="py-1 font-normal">{dayLabel(row.labels[0] ?? '')}</th><td>{format.format(row.visitors)}</td><td>{format.format(row.sessions)}</td><td>{format.format(row.views)}</td></tr>)}</tbody>
            </table>
          </details>
        </>}
      </Card>
      <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
        {sections.map(([key, title]) => {
          const rows = result.data[key] ?? []
          const maxViews = Math.max(1, ...rows.map((row) => row.views))
          return <Card key={key} className="min-w-0 p-4">
            <h2 className="mb-3 font-semibold">{title}</h2>
            {key === 'bangladesh' && <p className="mb-3 text-sm text-muted-foreground">Google estimates region and city. Coverage varies by location.</p>}
            {rows.length === 0 ? <p className="text-sm text-muted-foreground">No data in this period.</p> : <div className="max-h-96 overflow-auto">
              <table aria-label={title} className="w-full text-sm">
                <thead className="sticky top-0 bg-card"><tr><th scope="col" className="p-2 text-left">Name</th><th scope="col" className="p-2 text-right">Visitors</th><th scope="col" className="p-2 text-right">Views</th></tr></thead>
                <tbody>{rows.map(({ labels, visitors, views }) => <tr className="border-t" key={JSON.stringify(labels)}><th scope="row" className="p-1 text-left font-normal"><span className="relative block overflow-hidden rounded-md bg-muted/40 px-2 py-1.5"><span aria-hidden className="absolute inset-y-0 left-0 bg-primary/15" style={{ width: `${100 * views / maxViews}%` }} /><span className="relative break-words">{labels.join(' · ')}</span></span></th><td className="p-2 text-right tabular-nums">{format.format(visitors)}</td><td className="p-2 text-right tabular-nums">{format.format(views)}</td></tr>)}</tbody>
              </table>
            </div>}
          </Card>
        })}
      </div>
    </div>}
  </div>
}
