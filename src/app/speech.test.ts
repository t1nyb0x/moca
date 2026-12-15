import { expect, it, vi } from "vitest";
import { AudioPlayer, IDLE_PLAYBACK } from "@/audio/player";
import { NEUTRAL_CUE } from "@/domain/emotion/types";
import { ttsSynthesize } from "@/ipc";
import { SpeechQueue } from "./speech";

vi.mock("@/ipc", () => ({ ttsSynthesize: vi.fn() }));

it("中断後に届いた時刻表は捨て、次の音声にはその文の時刻表だけを渡す", async () => {
  const queue = new SpeechQueue();
  const wav = new ArrayBuffer(8);
  const timing = [{ end: 9, cue: { kind: "close" as const } }];
  const segment = { text: "あ", cue: NEUTRAL_CUE, gestures: [] };
  const play = vi.spyOn(AudioPlayer.prototype, "play").mockResolvedValue(IDLE_PLAYBACK);
  const seen = vi.fn();
  queue.onSegment = seen;
  let finish!: () => void;
  vi.mocked(ttsSynthesize)
    .mockImplementationOnce(() => new Promise((resolve) => {
      finish = () => resolve({ wav, timing });
    }))
    .mockResolvedValueOnce({ wav, timing })
    .mockResolvedValueOnce({ wav });
  try {
    queue.enqueue("id", segment);
    await Promise.resolve();
    queue.cancel();
    finish();
    const done = new Promise<void>((resolve) => {
      queue.onIdle = () => { if (seen.mock.calls.length === 2) resolve(); };
    });
    queue.enqueue("id", segment);
    queue.enqueue("id", segment);
    await done;
    expect(play).toHaveBeenCalledTimes(2);
    expect(seen.mock.calls.map(([, playback]) => playback.timing)).toEqual([timing, undefined]);
  } finally {
    play.mockRestore();
    await queue.dispose();
  }
});
