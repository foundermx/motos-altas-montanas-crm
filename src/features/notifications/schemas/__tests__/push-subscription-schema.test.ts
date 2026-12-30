import { describe, expect, it } from "vitest";

import { pushSubscriptionSchema } from "../notification-schema";

const keys = { p256dh: "BKey", auth: "secret" };
const ok = (endpoint: string) => pushSubscriptionSchema.safeParse({ endpoint, keys }).success;

describe("pushSubscriptionSchema", () => {
  it("accepts the push services of Chrome, Firefox, Safari and Edge", () => {
    expect(ok("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(ok("https://updates.push.services.mozilla.com/wpush/v2/abc")).toBe(true);
    expect(ok("https://web.push.apple.com/QAbc")).toBe(true);
    expect(ok("https://wns2-by3p.notify.windows.com/w/?token=abc")).toBe(true);
  });

  it("refuses any other host, look-alikes and plain http", () => {
    expect(ok("https://evil.example.com/fcm/send/abc")).toBe(false);
    expect(ok("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(ok("https://evilgoogleapis.com/x")).toBe(false);
    expect(ok("http://fcm.googleapis.com/fcm/send/abc")).toBe(false);
    expect(ok("https://169.254.169.254/latest")).toBe(false);
  });
});
