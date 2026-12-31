import { describe, test, expect } from "bun:test";
import { parseConfiguredPort } from "./ocproxy";

describe("ocproxy configured port", () => {
  test("reads json envelope value", () => {
    expect(parseConfiguredPort(JSON.stringify({ ok: true, data: { key: "port", value: 7420 } }))).toBe(7420);
  });
  test("reads human config get output", () => {
    expect(parseConfiguredPort("config get\n  key    port\n  value  7420\n")).toBe(7420);
    expect(parseConfiguredPort("proxy\n  port    7411\n")).toBe(7411);
  });
  test("rejects garbage and out-of-range", () => {
    expect(parseConfiguredPort("nope")).toBeNull();
    expect(parseConfiguredPort('{"data":{"value":99999}}')).toBeNull();
  });
});
