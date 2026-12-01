import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEnhancedLifetime } from "../ai/enhanced-lifetime";

describe("Enhanced Offline AI lifetime", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits for two minutes of inactivity, including a closed drawer with a draft", async () => {
    const dispose = vi.fn(async () => {});
    const lifetime = createEnhancedLifetime(dispose);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(dispose).not.toHaveBeenCalled();
    await lifetime.run(async () => {});
    await vi.advanceTimersByTimeAsync(100_000);
    lifetime.touch();
    await vi.advanceTimersByTimeAsync(100_000);
    lifetime.close(true);
    await vi.advanceTimersByTimeAsync(119_999);
    expect(dispose).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("releases when an empty drawer closes, after any active job finishes", async () => {
    const dispose = vi.fn(async () => {});
    const lifetime = createEnhancedLifetime(dispose);
    let finish!: () => void;
    const active = lifetime.run(() => new Promise<void>((resolve) => { finish = resolve; }));
    await Promise.resolve();
    lifetime.close(false);
    await vi.advanceTimersByTimeAsync(240_000);
    expect(dispose).not.toHaveBeenCalled();
    finish();
    await active;
    expect(dispose).toHaveBeenCalledOnce();
  });

  it("lets a reopen cancel the release requested by a previous close", async () => {
    const dispose = vi.fn(async () => {});
    const lifetime = createEnhancedLifetime(dispose);
    let finish!: () => void;
    const active = lifetime.run(() => new Promise<void>((resolve) => { finish = resolve; }));
    await Promise.resolve();
    lifetime.close(false);
    lifetime.touch();
    finish();
    await active;
    expect(dispose).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(dispose).toHaveBeenCalledOnce();
  });
});
