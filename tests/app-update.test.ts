import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppUpdate, type Cart } from '../src/lib/app-update'

class Worker extends EventTarget {
  state = 'installed'
  postMessage = vi.fn()
  become(state: string) { this.state = state; this.dispatchEvent(new Event('statechange')) }
}
class Registration extends EventTarget {
  active: Worker | null = new Worker()
  waiting: Worker | null = null
  installing: Worker | null = null
  update = vi.fn().mockResolvedValue(undefined)
}
class Container extends EventTarget {
  controller: object | null = {}
  registration = new Registration()
  ready = Promise.resolve(this.registration)
}
let container: Container, reload: ReturnType<typeof vi.fn<() => void>>
async function start(waiting = true) {
  if (waiting) container.registration.waiting = new Worker()
  const update = createAppUpdate(reload)
  await update.watch(container as unknown as ServiceWorkerContainer)
  return update
}
const cart = (value: Partial<Cart> = {}): Cart => ({ lines: 2, busy: false, replaces: false, save: vi.fn(() => true), ...value })
beforeEach(() => { vi.useFakeTimers(); container = new Container(); reload = vi.fn<() => void>() })
afterEach(() => vi.useRealTimers())

describe('pemberitahuan versi baru', () => {
  it('pemasangan pertama tidak memunculkan ajakan; versi berikutnya memunculkan tanpa memuat ulang', async () => {
    container.registration.active = null
    const { state } = await start(false), registration = container.registration
    const install = () => {
      const worker = new Worker()
      registration.installing = worker
      registration.dispatchEvent(new Event('updatefound'))
      registration.installing = null
      registration.waiting = worker
      worker.become('installed')
    }
    install()
    expect(state.available).toBe(false)
    registration.active = new Worker()
    install()
    expect(state.available).toBe(true)
    expect(reload).not.toHaveBeenCalled()
  })
  it('tanpa keranjang, satu tekan mengaktifkan versi baru lalu memuat ulang sekali', async () => {
    const update = await start(), worker = container.registration.waiting!
    update.press(); update.press()
    expect(worker.postMessage).toHaveBeenCalledExactlyOnceWith({ type: 'SKIP_WAITING' })
    expect(reload).not.toHaveBeenCalled()
    worker.become('activating'); worker.become('activated')
    expect(reload).toHaveBeenCalledOnce()
  })
  it('keranjang berisi butuh tekan kedua dan disimpan sebelum memuat ulang', async () => {
    const update = await start(), worker = container.registration.waiting!, filled = cart()
    update.guardCart(() => filled)
    update.press()
    expect(update.state.confirming).toBe(true)
    expect(worker.postMessage).not.toHaveBeenCalled()
    update.press()
    worker.become('activated')
    expect(filled.save).toHaveBeenCalled()
    expect(reload).toHaveBeenCalledOnce()
  })
  it('batal bila draf ditolak perangkat', async () => {
    const update = await start()
    update.guardCart(() => cart({ save: () => false }))
    update.press(); update.press()
    expect(container.registration.waiting!.postMessage).not.toHaveBeenCalled()
    expect(update.state.error).toContain('draf')
  })
  it('tidak memuat ulang saat order sedang disimpan, termasuk bila mulai disimpan di tengah jalan', async () => {
    const update = await start(), worker = container.registration.waiting!, current = cart({ lines: 0, busy: true })
    update.guardCart(() => current)
    update.press()
    expect(worker.postMessage).not.toHaveBeenCalled()
    current.busy = false
    update.press()
    current.busy = true
    worker.become('activated')
    expect(reload).not.toHaveBeenCalled()
    expect(update.state.applying).toBe(false)
  })
  it('tab lain mengaktifkan versi baru: tab ini hanya diberi tahu', async () => {
    const update = await start()
    update.dismiss()
    container.registration.waiting = null
    container.dispatchEvent(new Event('controllerchange'))
    expect(update.state.available).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    update.press()
    expect(reload).toHaveBeenCalledOnce()
  })
  it('aktivasi macet: berhenti menunggu dan tidak memuat ulang belakangan', async () => {
    const update = await start(), worker = container.registration.waiting!
    update.press()
    vi.advanceTimersByTime(10000)
    expect(update.state).toMatchObject({ applying: false, available: true })
    expect(update.state.error).not.toBe('')
    worker.become('activated')
    expect(reload).not.toHaveBeenCalled()
  })
  it('penjaga keranjang dilepas saat layar kasir ditutup; versi dicek tiap jam', async () => {
    const update = await start(), release = update.guardCart(() => cart())
    release()
    expect(update.cart.value).toBeUndefined()
    vi.advanceTimersByTime(3600000)
    expect(container.registration.update).toHaveBeenCalledOnce()
  })
})
