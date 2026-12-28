import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FirebaseError } from 'firebase/app'
import { ApiError } from '../src/lib/api'
import { errorText } from '../src/lib/error-text'
import { authErrorText } from '../src/lib/auth-methods'

const raw = 'raw server text'
let log: ReturnType<typeof vi.spyOn>
beforeEach(() => { log = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => log.mockRestore())
const text = (code: string, status = 409, fields: string[] = []) => errorText(new ApiError(code, raw, status, fields))

describe('pesan galat', () => {
  it.each(['PERMISSION_DENIED', 'SHIFT_NOT_OPEN', 'ORDER_NOT_PAID', 'KODE_BARU'])('%s menjadi kalimat Indonesia, aslinya tetap di konsol', (code) => {
    expect(text(code)).not.toContain(raw)
    expect(text(code)).not.toContain(code)
    expect(log).toHaveBeenCalledWith(expect.any(String), expect.any(ApiError))
  })
  it('menyebut sebab dan langkah yang sesuai', () => {
    expect(text('SHIFT_NOT_OPEN')).toMatch(/buka shift/i)
    expect(text('UNAUTHENTICATED', 401)).toMatch(/masuk lagi/i)
    expect(text('VALIDATION_FAILED', 422, ['phone', 'items[0].quantity'])).toContain('nomor telepon, jumlah')
    expect(text('VALIDATION_FAILED', 422, ['entah'])).toMatch(/isian/i)
  })
  it.each([['unavailable', 0], ['INTERNAL_ERROR', 500], ['KODE_BARU', 503]] as const)('%s: hasil belum pasti, jadi minta diperiksa sebelum mengulang', (code, status) => {
    expect(text(code, status)).toMatch(/sudah masuk sebelum mengulang/)
  })
  it('penolakan yang tidak dikenal tidak disebut belum pasti', () => {
    expect(text('KODE_BARU', 422)).toMatch(/menolak/)
  })
  it('pesan aplikasi sendiri tetap utuh dan tidak memenuhi konsol', () => {
    expect(errorText(new Error('Isi nama pelanggan.'))).toBe('Isi nama pelanggan.')
    expect(log).not.toHaveBeenCalled()
  })
  it('galat program dan nilai asing tidak tampil mentah', () => {
    for (const error of [new TypeError("Cannot read properties of undefined (reading 'x')"), 'boom', null, undefined, { code: 7 }])
      expect(errorText(error)).toMatch(/sudah masuk sebelum mengulang/)
    expect(log).toHaveBeenCalledTimes(5)
  })
  it('galat masuk memakai pesan masuk, galat API memakai pesan API', () => {
    expect(authErrorText(new FirebaseError('auth/code-expired', raw))).toContain('kedaluwarsa')
    expect(authErrorText(new ApiError('CUSTOMER_PHONE_TAKEN', raw, 409))).toContain('Nomor WhatsApp')
    expect(authErrorText(new Error('Akun berubah.'))).toBe('Akun berubah.')
  })
})
