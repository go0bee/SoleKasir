import { computed, reactive, shallowRef } from "vue";

/** Keranjang yang sedang terbuka di layar kasir. */
export interface Cart {
  lines: number;
  /** Order atau pelanggan sedang dikirim ke server. */
  busy: boolean;
  /** Menyimpan akan mengganti draf lain di perangkat ini. */
  replaces: boolean;
  /** Mengembalikan false bila perangkat menolak menyimpan. */
  save: () => boolean;
}

/** Versi baru hanya dipasang setelah tombol ditekan; halaman tidak pernah dimuat ulang sendiri. */
export function createAppUpdate(reload: () => void) {
  const state = reactive({
    available: false,
    confirming: false,
    replaces: false,
    applying: false,
    error: "",
  });
  const guard = shallowRef<() => Cart>();
  const cart = computed(() => guard.value?.());
  let registration: ServiceWorkerRegistration | undefined;

  function show() {
    if (state.applying) return;
    state.available = true;
    state.confirming = false;
    state.error = "";
  }
  async function watch(container: ServiceWorkerContainer) {
    registration = await container.ready;
    const current = registration;
    const follow = (worker: ServiceWorker | null) =>
      worker?.addEventListener("statechange", () => {
        // Tanpa versi aktif, ini pemasangan pertama, bukan pembaruan.
        if (worker.state === "installed" && current.active) show();
      });
    if (current.waiting && current.active) show();
    follow(current.installing);
    current.addEventListener("updatefound", () => follow(current.installing));
    // Tab lain sudah memasang versi baru: beri tahu saja, keranjang di sini tetap.
    if (container.controller)
      container.addEventListener("controllerchange", show);
    // Kasir bisa terbuka seharian tanpa pindah halaman penuh.
    setInterval(() => void current.update().catch(() => undefined), 3600000);
  }
  function guardCart(value: () => Cart) {
    guard.value = value;
    return () => {
      if (guard.value === value) guard.value = undefined;
    };
  }
  function dismiss() {
    state.available = false;
    state.confirming = false;
    state.error = "";
  }
  /** Diperiksa saat ditekan dan sekali lagi tepat sebelum memuat ulang. */
  function secured() {
    const open = guard.value?.();
    if (open?.busy)
      state.error = "Penyimpanan masih berjalan. Tunggu selesai, lalu tekan lagi.";
    else if (open?.lines && !open.save())
      state.error =
        "Perangkat menolak menyimpan draf. Selesaikan order ini dulu, lalu perbarui.";
    else return true;
    state.applying = false;
    return false;
  }
  function press() {
    if (state.applying) return;
    state.error = "";
    const open = guard.value?.();
    if (open?.lines && !state.confirming) {
      state.confirming = true;
      state.replaces = open.replaces;
      return;
    }
    if (!secured()) return;
    const waiting = registration?.waiting;
    if (!waiting) return reload();
    state.applying = true;
    const stop = new AbortController();
    const timer = setTimeout(() => {
      stop.abort();
      state.applying = false;
      state.error =
        "Versi baru belum bisa dipasang. Tutup tab SoleKasir lain, lalu coba lagi.";
    }, 10000);
    waiting.addEventListener(
      "statechange",
      () => {
        if (waiting.state !== "activated") return;
        stop.abort();
        clearTimeout(timer);
        if (secured()) reload();
      },
      { signal: stop.signal },
    );
    waiting.postMessage({ type: "SKIP_WAITING" });
  }
  return { state, cart, watch, guardCart, dismiss, press };
}

export const appUpdate = createAppUpdate(() => window.location.reload());
