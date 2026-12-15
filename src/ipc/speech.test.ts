import { describe, expect, it } from "vitest";
import {
  advanceAudioLipSync,
  createAudioLipSyncState,
  evaluateAudioLipSync,
} from "@/domain/lipsync/audio";
import { decodeSpeech } from "./speech";

const wav = [82, 73, 70, 70];

function packet(entries: [number, string][]) {
  const bytes = [76, 73, 80, 49, entries.length, 0, 0, 0];
  for (const [end, vowel] of entries) {
    bytes.push(end & 255, end >> 8, 0, 0, vowel.charCodeAt(0));
  }
  return new Uint8Array([...bytes, ...wav]).buffer;
}

describe("合成音声の受け渡し", () => {
  it("漢字の文字数に依存せず、無音・長音・休止を含む発音時刻に追従する", () => {
    const audio = decodeSpeech(packet([
      [10, "-"], [30, "o"], [55, "o"], [80, "a"], [120, "-"],
      [135, "i"], [155, "i"], [190, "e"], [225, "-"], [260, "i"], [300, "-"],
    ]));
    expect(new Uint8Array(audio.wav)).toEqual(new Uint8Array(wav));
    let state = createAudioLipSyncState("今日は、いい天気。", audio.timing);
    function sample(frame: number, amplitude = 0.5) {
      state = advanceAudioLipSync(state, 0.1, { progress: frame / 300, amplitude });
      return evaluateAudioLipSync(state);
    }
    expect(sample(0)).toEqual({});
    expect(sample(10)).toEqual({ oh: 1 });
    expect(sample(54)).toEqual({ oh: 1 });
    expect(sample(55)).toEqual({ aa: 1 });
    expect(sample(80)).toEqual({});
    expect(sample(125)).toEqual({ ih: 1 });
    expect(sample(189)).toEqual({ ee: 1 });
    expect(sample(190)).toEqual({});
    expect(sample(250)).toEqual({ ih: 1 });
    expect(sample(50)).toEqual({ ih: 1 });
    expect(sample(255, 0)).toEqual({});
    expect(sample(270)).toEqual({});
    expect(sample(300)).toEqual({});
  });

  it("時刻表のない WAV はそのまま文字同期に使える", () => {
    const bytes = new Uint8Array(wav).buffer;
    expect(decodeSpeech(bytes)).toEqual({ wav: bytes });
  });

  it("不正な区間や未知の記号があっても WAV を残す", () => {
    for (const bad of [packet([[1, "i"], [1, "o"]]), packet([[3, "?"]])]) {
      expect(decodeSpeech(bad)).toEqual({ wav: new Uint8Array(wav).buffer });
    }
    expect(() => decodeSpeech(packet([[1, "a"]]).slice(0, 9))).toThrow();
  });
});
