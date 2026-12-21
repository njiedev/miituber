import { FFLExpression as Face } from "./types";
import type { ExpressionPipelineFrame, MouthOpenSource } from "./expressionPipeline";

const closed = new Map<Face, Face>([
  [Face.OpenMouth, Face.Normal],
  [Face.Happy, Face.Smile],
  [Face.AngerOpenMouth, Face.Anger],
  [Face.SorrowOpenMouth, Face.Sorrow],
  [Face.SurpriseOpenMouth, Face.Surprise],
  [Face.BlinkOpenMouth, Face.Blink],
  [Face.WinkLeftOpenMouth, Face.WinkLeft],
  [Face.WinkRightOpenMouth, Face.WinkRight],
]);

export class SpeechCycle {
  private start = 0;
  private last?: number;
  private source?: MouthOpenSource;

  reset() {
    this.last = undefined;
  }

  update(
    frame: Pick<ExpressionPipelineFrame,
      "expressionIndex" | "cameraMouthOpenSignal" | "microphoneMouthOpenSignal">,
    now: number,
    source: MouthOpenSource,
  ): Face {
    const base = frame.expressionIndex;
    if (source === "camera" || !frame.microphoneMouthOpenSignal ||
        (source === "max" && frame.cameraMouthOpenSignal)) {
      this.reset();
      return base;
    }
    if (this.source !== source || this.last === undefined || now < this.last || now - this.last > 300) {
      this.start = now;
    }
    this.source = source;
    this.last = now;
    // Leave short syllables alone. Close for 80 ms after every 160 ms open.
    return (now - this.start) % 240 >= 160 ? closed.get(base) ?? base : base;
  }
}
