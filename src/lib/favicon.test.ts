import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { renderFavicon, uploadedLogoName } from "./favicon";

describe("favicon", () => {
  it("accepts only local uploaded logo names", () => {
    expect(uploadedLogoName("/api/logo/logo-123-abcd.png")).toBe("logo-123-abcd.png");
    for (const url of ["https://evil.test/logo.png", "/api/logo/../../secret", "/api/logo/logo-x.svg", "/api/logo/logo-x.png?x=1"]) expect(uploadedLogoName(url)).toBeNull();
  });
  it("pads non-square images and returns PNG", async () => {
    const source = await sharp({ create: { width: 120, height: 30, channels: 3, background: "#ff0000" } }).jpeg().toBuffer();
    const png = await renderFavicon(source);
    expect(await sharp(png).metadata()).toMatchObject({ width: 64, height: 64, format: "png" });
    const { data, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
    expect([...data.subarray(0, 3)]).toEqual([255, 255, 255]);
    expect(data[(32 * info.width + 32) * info.channels]).toBeGreaterThan(240);
  });
  it("falls back for missing and corrupt uploads", async () => {
    expect(await renderFavicon(Buffer.from("bad image"))).toEqual(await renderFavicon());
  });
});
