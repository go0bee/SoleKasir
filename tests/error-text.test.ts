import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FirebaseError } from 'firebase/app'
import { errorText } from '../src/lib/error-text'
import { authErrorText } from '../src/lib/auth-methods'

const codes = ['permission-denied', 'unavailable', 'deadline-exceeded', 'resource-exhausted', 'failed-precondition', 'not-found', 'unauthenticated', 'aborted', 'already-exists', 'unknown']
const raw = 'Missing or insufficient permissions.'
let log: ReturnType<typeof vi.spyOn>
beforeEach(() => { log = vi.spyOn(console, 'error').mockImplementation(() => {}) })
afterEach(() => log.mockRestore())

describe('pesan galat', () => {
  it.each(codes)('%s menjadi kalimat Indonesia, aslinya tetap di konsol', (code) => {
    const error = new FirebaseError(code, raw)
    const text = errorText(error)
    expect(text).not.toContain(raw)
    expect(text).not.toContain(code)
    expect(text.split('. ').length).toBeGreaterThan(1)
    expect(log).toHaveBeenCalledWith(expect.any(String), error)
    expect(errorText(new FirebaseError('firestore/' + code, raw))).toBe(text)
  })
  it('menyebut sebab dan langkah yang sesuai', () => {
    const text = (code: string) => errorText(new FirebaseError(code, raw))
    expect(text('permission-denied')).toMatch(/menolak.*hubungi/i)
    expect(text('resource-exhausted')).toMatch(/batas.*tunggu/i)
    expect(text('unauthenticated')).toMatch(/sesi.*masuk lagi/i)
    expect(text('not-found')).toMatch(/tidak ditemukan.*daftar/i)
    expect(text('aborted')).toMatch(/bersamaan.*coba lagi/i)
    expect(text('already-exists')).toMatch(/sudah ada.*daftar/i)
  })
  it.each(['unavailable', 'deadline-exceeded', 'unknown', 'internal', 'cancelled', 'kode-baru'])(
    '%s: hasil belum pasti, jadi minta diperiksa sebelum mengulang', (code) => {
      expect(errorText(new FirebaseError(code, raw))).toMatch(/sudah masuk sebelum mengulang/)
    })
  it('tidak pernah menyatakan catatan gagal atau tidak tersimpan', () => {
    for (const code of [...codes, 'internal', 'invalid-argument', 'kode-baru'])
      expect(errorText(new FirebaseError(code, raw))).not.toMatch(/(tidak|belum|gagal) (ter|di)?simpan|(tidak|belum) (tercatat|berhasil|masuk)|gagal/i)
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
  it('galat Firestore saat mendaftar juga diterjemahkan; galat masuk tetap memakai pesan masuk', () => {
    const denied = new FirebaseError('permission-denied', raw)
    expect(authErrorText(denied)).toBe(errorText(denied))
    expect(authErrorText(new FirebaseError('auth/code-expired', raw))).toContain('kedaluwarsa')
    expect(authErrorText(new Error('Akun berubah.'))).toBe('Akun berubah.')
  })
})
