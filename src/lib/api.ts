export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly status = 0,
    readonly fields: string[] = [],
    readonly requestId = "",
  ) {
    super(message);
    this.name = "ApiError";
  }
}
/** Jawaban belum diterima: catatan bisa saja sudah masuk. */
export const isUncertain = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === "unavailable" || error.status >= 500);

export interface Page<T> {
  rows: T[];
  /** Nomor halaman berikutnya. */
  cursor: number;
  hasMore: boolean;
}
export type Query = Record<string, string | number | boolean | undefined>;
export interface ApiOptions {
  baseUrl: string;
  /** Token masuk; `fresh` meminta token baru dari penyedia akun. */
  token: (fresh: boolean) => Promise<string>;
  storeId: () => string;
  fetch?: typeof fetch;
  timeout?: number;
  wait?: (ms: number) => Promise<void>;
  onStoreClosed?: () => void;
}
interface Envelope<T> {
  data: T;
  meta?: { page?: number; page_size?: number; total?: number };
}
const pageSize = 100,
  maxRows = 10000;

export function createApi(options: ApiOptions) {
  const send = options.fetch || ((...args) => fetch(...args)),
    wait =
      options.wait || ((ms) => new Promise((done) => setTimeout(done, ms)));

  async function once<T>(
    method: string,
    path: string,
    body: unknown,
    key: string | undefined,
    fresh: boolean,
    signed: boolean,
  ): Promise<Envelope<T>> {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (signed) {
      headers.Authorization = `Bearer ${await options.token(fresh)}`;
      const store = options.storeId();
      if (store) headers["X-Store-ID"] = store;
    }
    if (key) headers["Idempotency-Key"] = key;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    let response: Response, text: string;
    try {
      response = await send(`${options.baseUrl}/api/v1${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(options.timeout || 20000),
      });
      text = await response.text();
    } catch (error) {
      throw new ApiError("unavailable", String(error));
    }
    if (response.status === 204) return { data: undefined as T };
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Bukan jawaban API: alamat salah, atau perantara sedang gangguan.
      throw new ApiError(
        response.status >= 500 ? "unavailable" : "API_UNREACHABLE",
        `Jawaban ${response.status} bukan JSON`,
        response.status,
      );
    }
    if (!response.ok) {
      const error = parsed?.error || {};
      const failure = new ApiError(
        error.code || "unavailable",
        error.message || `HTTP ${response.status}`,
        response.status,
        (error.details || []).map((detail: { field: string }) => detail.field),
        parsed?.meta?.request_id || "",
      );
      throw failure;
    }
    return parsed;
  }

  async function request<T>(
    method: string,
    path: string,
    body?: unknown,
    key?: string,
    signed = true,
  ): Promise<Envelope<T>> {
    let fresh = false;
    for (let attempt = 0; ; attempt++) {
      try {
        return await once<T>(method, path, body, key, fresh, signed);
      } catch (error) {
        if (!(error instanceof ApiError)) throw error;
        if (error.code === "UNAUTHENTICATED" && !fresh) {
          fresh = true;
          continue;
        }
        // Ditolak karena terlalu rapat, jadi belum diproses dan aman diulang.
        if (error.code === "RATE_LIMITED" && attempt < 4) {
          await wait(1000 * (attempt + 1));
          continue;
        }
        if (error.code === "SUBSCRIPTION_INACTIVE") options.onStoreClosed?.();
        throw error;
      }
    }
  }

  const search = (query: Query = {}) => {
    const params = new URLSearchParams();
    for (const [name, value] of Object.entries(query))
      if (value !== undefined && value !== "") params.set(name, String(value));
    const text = params.toString();
    return text ? `?${text}` : "";
  };
  async function page<T>(
    path: string,
    query: Query = {},
    cursor: unknown = 1,
    size = 25,
  ): Promise<Page<T>> {
    const current = Number(cursor) || 1;
    const { data, meta } = await request<T[]>(
      "GET",
      path + search({ ...query, page: current, page_size: size }),
    );
    return {
      rows: data,
      cursor: current + 1,
      hasMore: current * size < (meta?.total ?? 0),
    };
  }
  return {
    page,
    async get<T>(path: string, query?: Query) {
      return (await request<T>("GET", path + search(query))).data;
    },
    /** Halaman pelanggan: tanpa akun, dan tanpa mengirim token siapa pun. */
    async open<T>(path: string) {
      return (await request<T>("GET", path, undefined, undefined, false)).data;
    },
    async post<T>(path: string, body?: unknown, key?: string) {
      return (await request<T>("POST", path, body, key)).data;
    },
    async put<T>(path: string, body: unknown) {
      return (await request<T>("PUT", path, body)).data;
    },
    /** Semua halaman. Berhenti dengan pesan daripada menampilkan sebagian. */
    async all<T extends object>(path: string, query: Query = {}) {
      const rows: T[] = [];
      let next: Page<T> = { rows, cursor: 1, hasMore: true };
      while (next.hasMore) {
        next = await page<T>(path, query, next.cursor, pageSize);
        rows.push(...next.rows);
        if (rows.length >= maxRows && next.hasMore)
          throw new Error(
            "Datanya terlalu banyak untuk dimuat sekaligus. Persempit tanggal atau saringannya.",
          );
      }
      return rows;
    },
  };
}
