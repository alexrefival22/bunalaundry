import { request, writeOnce, onExpired } from "./api";
import { beforeEach, describe, expect, it, vi } from "vitest";
const store = vi.hoisted(() => new Map<string, string>());
vi.mock("expo-secure-store", () => ({
  getItemAsync: async (key: string) => store.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => {
    store.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    store.delete(key);
  },
}));
beforeEach(() => {
  store.clear();
  vi.unstubAllGlobals();
});
describe("mobile transport", () => {
  it("handles a hosting HTML error without exposing parser errors", async () => {
    store.set("session", "old");
    const expired = vi.fn();
    onExpired(expired);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("<html>Unauthorized</html>", { status: 401 }),
        ),
    );
    await expect(request("/api/orders")).rejects.toThrow("Sesi berakhir");
    expect(store.has("session")).toBe(false);
    expect(expired).toHaveBeenCalledOnce();
  });
  it("stores login cookie without password and sends it to the API", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { role: "OWNER" } }), {
          headers: { "Set-Cookie": "buna_session=opaque; HttpOnly; Secure" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: { name: "Owner" } })),
      );
    vi.stubGlobal("fetch", fetcher);
    await request("/api/auth/login", "POST", {
      email: "test@example.test",
      password: "example-password",
    });
    await request("/api/auth/me");
    expect(store.get("session")).toBe("buna_session=opaque");
    expect(fetcher.mock.calls[1][1].headers.Cookie).toBe("buna_session=opaque");
    expect([...store.values()].join()).not.toContain("example-password");
  });
  it("clears expired session and notifies UI", async () => {
    store.set("session", "old");
    const expired = vi.fn();
    onExpired(expired);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ error: { message: "Sesi berakhir" } }),
            { status: 401 },
          ),
        ),
    );
    await expect(request("/api/orders")).rejects.toThrow("Sesi berakhir");
    expect(store.has("session")).toBe(false);
    expect(expired).toHaveBeenCalledOnce();
  });
  it("fences uncertain writes and never retries them", async () => {
    const fetcher = vi
      .fn()
      .mockRejectedValue(new TypeError("Network request failed"));
    vi.stubGlobal("fetch", fetcher);
    await expect(writeOnce("/api/orders", {})).rejects.toThrow(
      "Hasil belum dapat dipastikan",
    );
    await expect(writeOnce("/api/orders", {})).rejects.toThrow(
      "belum dipastikan",
    );
    expect(fetcher).toHaveBeenCalledOnce();
    expect(store.has("pending-write")).toBe(true);
  });
  it("clears write fence only after server success", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ data: { order: { id: "test" } } })),
        ),
    );
    await writeOnce("/api/orders", {});
    expect(store.has("pending-write")).toBe(false);
  });
  it("rejects arbitrary URLs before sending credentials", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(request("https://example.test")).rejects.toThrow(
      "tidak diizinkan",
    );
    expect(fetcher).not.toHaveBeenCalled();
  });
});
