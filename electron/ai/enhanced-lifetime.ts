const IDLE_MS = 2 * 60 * 1000;

/** Model sessions stay alive across a draft, but never expire during a job. */
export function createEnhancedLifetime(
  dispose: () => Promise<void> | void,
  idleMs = IDLE_MS,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = 0;
  let releaseOnFinish = false;
  let disposal: Promise<void> | undefined;
  const waitingForDisposal: Array<() => void> = [];

  const stopTimer = () => {
    clearTimeout(timer);
    timer = undefined;
  };
  const release = () => {
    stopTimer();
    if (!disposal) {
      disposal = Promise.resolve()
        .then(() => dispose())
        .finally(() => {
          disposal = undefined;
          for (const resolve of waitingForDisposal.splice(0)) resolve();
        });
    }
    return disposal;
  };
  const schedule = () => {
    stopTimer();
    if (active) return;
    timer = setTimeout(() => void release().catch(() => {}), idleMs);
    timer.unref?.();
  };
  const touch = () => {
    if (!waitingForDisposal.length) releaseOnFinish = false;
    schedule();
  };

  return {
    touch,
    close(hasDraft: boolean) {
      if (hasDraft) {
        touch();
      } else if (active) {
        releaseOnFinish = true;
        stopTimer();
      } else {
        void release().catch(() => {});
      }
    },
    async run<T>(work: () => Promise<T>): Promise<T> {
      // An explicit engine change/removal is allowed to finish before a new job.
      if (waitingForDisposal.length) {
        await new Promise<void>((resolve) => waitingForDisposal.push(resolve));
      }
      touch();
      active++;
      stopTimer();
      try {
        await disposal;
        return await work();
      } finally {
        active--;
        if (!active) {
          if (releaseOnFinish) {
            releaseOnFinish = false;
            void release().catch(() => {});
          } else {
            schedule();
          }
        }
      }
    },
    async disposeWhenFree() {
      stopTimer();
      if (!active) return release();
      releaseOnFinish = true;
      await new Promise<void>((resolve) => waitingForDisposal.push(resolve));
    },
  };
}
