import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";
import { AudioCess, verifyWebhook } from "../src/index.js";

function sign(body: string, secret: string, ts: number): string {
  const v1 = createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex");
  return `t=${ts},v1=${v1}`;
}

describe("verifyWebhook", () => {
  const secret = "whsec_node_sdk_test";
  const body = '{"hello":"world"}';

  it("returns true for a valid signature", () => {
    const ts = Math.floor(Date.now() / 1000);
    expect(verifyWebhook(body, sign(body, secret, ts), secret)).toBe(true);
    expect(AudioCess.verifyWebhook(body, sign(body, secret, ts), secret)).toBe(true);
  });

  it("returns false for a tampered body", () => {
    const ts = Math.floor(Date.now() / 1000);
    expect(verifyWebhook(body + "x", sign(body, secret, ts), secret)).toBe(false);
  });

  it("returns false for an expired timestamp", () => {
    const ts = Math.floor(Date.now() / 1000) - 10 * 60;
    expect(verifyWebhook(body, sign(body, secret, ts), secret)).toBe(false);
  });

  it("returns false for missing header / secret", () => {
    expect(verifyWebhook(body, null, secret)).toBe(false);
    expect(verifyWebhook(body, "", secret)).toBe(false);
    expect(verifyWebhook(body, sign(body, secret, Math.floor(Date.now()/1000)), "")).toBe(false);
  });

  it("accepts Uint8Array body", () => {
    const ts = Math.floor(Date.now() / 1000);
    const buf = new TextEncoder().encode(body);
    expect(verifyWebhook(buf, sign(body, secret, ts), secret)).toBe(true);
  });
});
