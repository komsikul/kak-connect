import { describe, expect, it } from "vitest";
import { chromeIntentUrl, detectInAppBrowser, friendlyError, initials, looksSensitive } from "@/lib/utils";
import { safeNext } from "@/lib/safe-next";

const IG_ANDROID = "Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 360.0.0.30.109 Android";
const IG_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0";
const CHROME = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

describe("deteksi browser dalam aplikasi", () => {
  it("mengenali Instagram Android dan iOS", () => {
    expect(detectInAppBrowser(IG_ANDROID)).toMatchObject({ inApp: true, app: "Instagram", android: true });
    expect(detectInAppBrowser(IG_IOS)).toMatchObject({ inApp: true, app: "Instagram", ios: true });
  });
  it("tidak salah menandai Chrome biasa", () => {
    expect(detectInAppBrowser(CHROME).inApp).toBe(false);
  });
  it("membuat tautan intent Chrome yang benar", () => {
    expect(chromeIntentUrl("https://kak-connect.netlify.app/masuk?next=/chat")).toBe(
      "intent://kak-connect.netlify.app/masuk?next=/chat#Intent;scheme=https;package=com.android.chrome;end",
    );
  });
});

describe("safeNext mencegah open redirect", () => {
  it.each([
    ["/forum", "/forum"],
    ["https://jahat.com", "/chat"],
    ["//jahat.com", "/chat"],
    ["/\\jahat.com", "/chat"],
    ["/masuk", "/chat"],
    [null, "/chat"],
  ])("%s → %s", (input, out) => expect(safeNext(input)).toBe(out));
});

describe("inisial avatar", () => {
  it.each([
    ["Ateng Sulaeman", "AS"],
    ["shafira", "S"],
    ["  ", "?"],
    ["M. Alif Rahman S.", "MS"],
  ])("%s → %s", (name, out) => expect(initials(name)).toBe(out));
});

describe("peringatan data sensitif", () => {
  it("mendeteksi NIK, nomor HP, dan password", () => {
    expect(looksSensitive("NIK saya 3201234567890123")).toBe(true);
    expect(looksSensitive("WA 081234567890 ya")).toBe(true);
    expect(looksSensitive("password akun saya abc")).toBe(true);
  });
  it("tidak mengganggu pesan biasa", () => {
    expect(looksSensitive("Ada yang tahu syarat beasiswa LPDP 2027?")).toBe(false);
  });
});

describe("pesan galat ramah", () => {
  it("menerjemahkan galat RLS", () => {
    expect(friendlyError({ message: "new row violates row-level security policy" })).toMatch(/izin/);
  });
});
