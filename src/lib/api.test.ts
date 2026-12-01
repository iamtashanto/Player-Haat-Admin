import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api, setUnauthorizedHandler, tokenStore } from './api'

const response = (status: number, body: object = {}) => new Response(JSON.stringify(body), { status })

describe('admin session recovery', () => {
  const unauthorized = vi.fn()

  beforeEach(() => {
    unauthorized.mockClear()
    setUnauthorizedHandler(unauthorized)
    tokenStore.set('old-token')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    setUnauthorizedHandler(null)
    tokenStore.set(null)
  })

  it('preserves the session across an unavailable refresh and recovers on retry', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(503))
      .mockResolvedValueOnce(response(401))
      .mockResolvedValueOnce(response(200, { data: { accessToken: 'new-token' } }))
      .mockResolvedValueOnce(response(200, { data: { name: 'Admin' } }))
    vi.stubGlobal('fetch', fetch)

    await expect(api.get('/admin/me')).rejects.toMatchObject({ status: 503 })
    expect(tokenStore.get()).toBe('old-token')
    expect(unauthorized).not.toHaveBeenCalled()
    await expect(api.get('/admin/me')).resolves.toMatchObject({ data: { name: 'Admin' } })
    expect(fetch.mock.lastCall?.[1].headers.Authorization).toBe('Bearer new-token')
  })

  it('clears a session the refresh endpoint rejects', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response(401)))
    await expect(api.get('/admin/me')).rejects.toMatchObject({ status: 401 })
    expect(tokenStore.get()).toBeNull()
    expect(unauthorized).toHaveBeenCalledOnce()
  })
})
