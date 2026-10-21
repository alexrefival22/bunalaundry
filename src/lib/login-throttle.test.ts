import { describe, expect, it } from "vitest";
import {
  EMPTY_LOGIN_THROTTLE,
  LOGIN_LOCK_MS,
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  evaluateLoginThrottle,
  formatRetryAfter,
  loginFailureMessage,
  loginLockMessage,
  normaliseLoginEmail,
  normaliseLoginIp,
  registerLoginFailure,
} from "@/lib/login-throttle";

const NOW = new Date("2026-10-21T09:00:00.000Z").getTime();
const MINUTE = 60_000;

describe("normaliseLoginEmail / normaliseLoginIp", () => {
  it("menyeragamkan email agar hitungan tidak bisa diakali huruf besar", () => {
    expect(normaliseLoginEmail("  Owner@BunaLaundry.ID ")).toBe("owner@bunalaundry.id");
  });

  it("memakai satu ember untuk permintaan tanpa IP", () => {
    expect(normaliseLoginIp(null)).toBe("unknown");
    expect(normaliseLoginIp(undefined)).toBe("unknown");
    expect(normaliseLoginIp("   ")).toBe("unknown");
    expect(normaliseLoginIp(" 127.0.0.1 ")).toBe("127.0.0.1");
  });
});

describe("evaluateLoginThrottle", () => {
  it("mengizinkan percobaan pertama dengan lima kesempatan", () => {
    const decision = evaluateLoginThrottle(EMPTY_LOGIN_THROTTLE, NOW);
    expect(decision.allowed).toBe(true);
    expect(decision.failures).toBe(0);
    expect(decision.remainingAttempts).toBe(LOGIN_MAX_FAILURES);
    expect(decision.retryAfterMs).toBe(0);
    expect(decision.lockedUntil).toBeNull();
  });

  it("menolak saat masih terkunci dan memberi sisa waktu tunggu", () => {
    const decision = evaluateLoginThrottle(
      { failures: 5, firstFailureAt: NOW - MINUTE, lockedUntil: NOW + 10 * MINUTE },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.remainingAttempts).toBe(0);
    expect(decision.retryAfterMs).toBe(10 * MINUTE);
    expect(decision.lockedUntil).toBe(NOW + 10 * MINUTE);
  });

  it("membuka kunci yang sudah lewat dan memulai hitungan dari nol", () => {
    const decision = evaluateLoginThrottle(
      { failures: 5, firstFailureAt: NOW - 20 * MINUTE, lockedUntil: NOW - MINUTE },
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.failures).toBe(0);
    expect(decision.remainingAttempts).toBe(LOGIN_MAX_FAILURES);
    expect(decision.lockedUntil).toBeNull();
  });

  it("mereset kegagalan bila jendela 15 menit sudah lewat", () => {
    const decision = evaluateLoginThrottle(
      { failures: 4, firstFailureAt: NOW - LOGIN_WINDOW_MS, lockedUntil: null },
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.failures).toBe(0);
    expect(decision.remainingAttempts).toBe(LOGIN_MAX_FAILURES);
  });

  it("masih menghitung kegagalan tepat sebelum jendela berakhir", () => {
    const decision = evaluateLoginThrottle(
      { failures: 3, firstFailureAt: NOW - LOGIN_WINDOW_MS + 1, lockedUntil: null },
      NOW,
    );
    expect(decision.failures).toBe(3);
    expect(decision.remainingAttempts).toBe(2);
  });

  it("menolak state yang sudah mentok tanpa kunci (mis. data lama)", () => {
    const decision = evaluateLoginThrottle(
      { failures: 5, firstFailureAt: NOW - MINUTE, lockedUntil: null },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.remainingAttempts).toBe(0);
  });
});

describe("registerLoginFailure", () => {
  it("menambah hitungan dan mengurangi sisa percobaan", () => {
    const result = registerLoginFailure(EMPTY_LOGIN_THROTTLE, NOW);
    expect(result.failures).toBe(1);
    expect(result.remainingAttempts).toBe(4);
    expect(result.lockedNow).toBe(false);
    expect(result.retryAfterMs).toBe(0);
    expect(result.state).toEqual({
      failures: 1,
      firstFailureAt: NOW,
      lockedUntil: null,
    });
  });

  it("mempertahankan firstFailureAt selama jendela masih berjalan", () => {
    const first = NOW - 5 * MINUTE;
    const result = registerLoginFailure(
      { failures: 2, firstFailureAt: first, lockedUntil: null },
      NOW,
    );
    expect(result.failures).toBe(3);
    expect(result.state.firstFailureAt).toBe(first);
  });

  it("mengunci pada kegagalan kelima", () => {
    const result = registerLoginFailure(
      { failures: 4, firstFailureAt: NOW - MINUTE, lockedUntil: null },
      NOW,
    );
    expect(result.failures).toBe(LOGIN_MAX_FAILURES);
    expect(result.remainingAttempts).toBe(0);
    expect(result.lockedNow).toBe(true);
    expect(result.retryAfterMs).toBe(LOGIN_LOCK_MS);
    expect(result.state.lockedUntil).toBe(NOW + LOGIN_LOCK_MS);
  });

  it("tidak pernah mengunci sebelum batas tercapai", () => {
    let state = { ...EMPTY_LOGIN_THROTTLE };
    for (let attempt = 1; attempt < LOGIN_MAX_FAILURES; attempt += 1) {
      const result = registerLoginFailure(state, NOW);
      expect(result.lockedNow).toBe(false);
      expect(result.state.lockedUntil).toBeNull();
      state = result.state;
    }
    expect(state.failures).toBe(LOGIN_MAX_FAILURES - 1);
  });

  it("memulai jendela baru setelah jendela lama kedaluwarsa", () => {
    const result = registerLoginFailure(
      { failures: 4, firstFailureAt: NOW - LOGIN_WINDOW_MS - 1, lockedUntil: null },
      NOW,
    );
    expect(result.failures).toBe(1);
    expect(result.lockedNow).toBe(false);
    expect(result.state.firstFailureAt).toBe(NOW);
  });

  it("memulai hitungan baru setelah kunci lama berakhir", () => {
    const result = registerLoginFailure(
      { failures: 5, firstFailureAt: NOW - 40 * MINUTE, lockedUntil: NOW - MINUTE },
      NOW,
    );
    expect(result.failures).toBe(1);
    expect(result.lockedNow).toBe(false);
    expect(result.state.firstFailureAt).toBe(NOW);
  });
});

describe("formatRetryAfter", () => {
  it("menampilkan detik untuk waktu tunggu singkat", () => {
    expect(formatRetryAfter(500)).toBe("1 detik");
    expect(formatRetryAfter(45_000)).toBe("45 detik");
  });

  it("membulatkan ke atas ke menit penuh", () => {
    expect(formatRetryAfter(60_000)).toBe("1 menit");
    expect(formatRetryAfter(90_000)).toBe("2 menit");
    expect(formatRetryAfter(LOGIN_LOCK_MS)).toBe("15 menit");
  });

  it("memakai jam untuk waktu tunggu yang sangat panjang", () => {
    expect(formatRetryAfter(2 * 60 * MINUTE)).toBe("2 jam");
  });
});

describe("pesan kesalahan login", () => {
  it("menyebut sisa percobaan selama belum terkunci", () => {
    expect(loginFailureMessage(4)).toBe("Email atau kata sandi salah. Sisa 4 percobaan.");
    expect(loginFailureMessage(1)).toBe("Email atau kata sandi salah. Sisa 1 percobaan.");
  });

  it("menjelaskan kunci sementara saat batas tercapai", () => {
    expect(loginFailureMessage(0)).toContain("dikunci sementara");
  });

  it("menyertakan durasi tunggu pada pesan 429", () => {
    const message = loginLockMessage(LOGIN_LOCK_MS);
    expect(message).toContain("Terlalu banyak percobaan login");
    expect(message).toContain("15 menit");
  });
});
