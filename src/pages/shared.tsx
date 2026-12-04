export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      {description && <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{description}</p>}
    </div>
  )
}

export function NotFound() {
  return (
    <div className="grid min-h-[50vh] place-items-center text-center">
      <div>
        <p className="text-5xl font-bold text-primary">404</p>
        <p className="mt-2 text-muted-foreground">That page doesn’t exist.</p>
      </div>
    </div>
  )
}

export function PageLoading({ label = 'Loading page' }: { label?: string }) {
  return <div role="status" className="space-y-4 motion-safe:animate-pulse">
    <span className="sr-only">{label}</span>
    <div aria-hidden className="h-8 w-48 rounded-md bg-muted" />
    <div aria-hidden className="grid gap-3 sm:grid-cols-3">
      <div className="h-24 rounded-xl border bg-card" />
      <div className="h-24 rounded-xl border bg-card" />
      <div className="h-24 rounded-xl border bg-card" />
    </div>
    <div aria-hidden className="h-40 rounded-xl border bg-card" />
  </div>
}
