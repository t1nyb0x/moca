import type { LipTiming } from "@/domain/lipsync/audio";
import type { Viseme } from "@/domain/lipsync/viseme";

const vowels = new Map<string, Viseme>([
  ["a", "aa"], ["i", "ih"], ["u", "ou"], ["e", "ee"], ["o", "oh"],
]);

/** docs/ipc-contract.md 2.7。時刻表がない合成器は従来の WAV を返す。 */
export function decodeSpeech(bytes: ArrayBuffer): { wav: ArrayBuffer; timing?: LipTiming[] } {
  const view = new DataView(bytes);
  if (bytes.byteLength < 8 || view.getUint32(0) !== 0x4c495031) return { wav: bytes }; // LIP1

  const count = view.getUint32(4, true);
  const offset = 8 + count * 5;
  if (offset >= bytes.byteLength) throw new Error("音声データが途中で切れています");
  const wav = bytes.slice(offset);
  const timing: LipTiming[] = [];
  let previous = 0;
  for (let pos = 8; pos < offset; pos += 5) {
    const end = view.getUint32(pos, true);
    const symbol = String.fromCharCode(view.getUint8(pos + 4));
    const viseme = vowels.get(symbol);
    if (end <= previous || (symbol !== "-" && !viseme)) return { wav };
    timing.push({ end, cue: viseme ? { kind: "viseme", viseme } : { kind: "close" } });
    previous = end;
  }
  return { wav, timing };
}
