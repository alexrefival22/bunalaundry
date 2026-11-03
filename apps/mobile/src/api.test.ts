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
  it("uses the same durable financial fence for order edits",async()=>{
    const fetcher=vi.fn().mockResolvedValue(new Response(JSON.stringify({data:{id:"o1"}})));
    vi.stubGlobal("fetch",fetcher);
    await writeOnce("/api/orders/o1",{notes:"edited"},"PATCH");
    expect(fetcher.mock.calls[0][1].method).toBe("PATCH");
    expect(store.has("pending-write")).toBe(false);
  });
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
  it.each([400, 422, 403])("unlocks a definitively rejected %i write and allows corrected submission", async (status) => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        error: { message: "Data tidak valid", details: { fieldErrors: { discountValue: ["Diskon melebihi batas"] } } },
      }), { status }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { id: "corrected" } })));
    vi.stubGlobal("fetch", fetcher);
    await expect(writeOnce("/api/orders", {})).rejects.toThrow("discountValue: Diskon melebihi batas");
    expect(store.has("pending-write")).toBe(false);
    await expect(writeOnce("/api/orders", {})).resolves.toEqual({ id: "corrected" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
  it.each([500, 503, 408])("keeps ambiguous %i responses fenced", async (status) => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "Tidak selesai" } }), { status }));
    vi.stubGlobal("fetch", fetcher);
    await expect(writeOnce("/api/orders", {})).rejects.toThrow("Tidak selesai");
    expect(store.has("pending-write")).toBe(true);
    await expect(writeOnce("/api/orders", {})).rejects.toThrow("belum dipastikan");
    expect(fetcher).toHaveBeenCalledOnce();
  });
  it("keeps HTML client errors fenced because no API rejection was confirmed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>Proxy failure</html>", { status: 400 })));
    await expect(writeOnce("/api/orders", {})).rejects.toThrow("Server belum");
    expect(store.has("pending-write")).toBe(true);
  });
  it("never removes a pre-existing fence while rejecting a new write", async () => {
    store.set("pending-write", "previous uncertain transaction");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    await expect(writeOnce("/api/orders", {})).rejects.toThrow("belum dipastikan");
    expect(store.get("pending-write")).toBe("previous uncertain transaction");
    expect(fetcher).not.toHaveBeenCalled();
  });
});
