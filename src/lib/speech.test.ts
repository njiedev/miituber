import { describe, expect, it } from "vitest";
import { AvatarPoseCoordinator } from "./avatarPoseCoordinator";
import { ExpressionPipeline } from "./expressionPipeline";
import { SpeechCycle } from "./speech";
import { createDefaultTuningProfile } from "./tuningProfile";
import { FFLExpression as Face } from "./types";

const speaking = {
  expressionIndex: Face.OpenMouth,
  cameraMouthOpenSignal: false,
  microphoneMouthOpenSignal: true,
};

describe("speech cadence", () => {
  it("always applies cadence to sustained mic input and restarts on reset", () => {
    const pose = new AvatarPoseCoordinator(new ExpressionPipeline(createDefaultTuningProfile()));
    expect(pose.updateMicrophone(1000, 0.9, "mic").expressionIndex).toBe(Face.OpenMouth);
    expect(pose.updateMicrophone(1170, 0.9, "mic").expressionIndex).toBe(Face.Normal);
    pose.reset();
    expect(pose.updateMicrophone(1180, 0.9, "mic").expressionIndex).toBe(Face.OpenMouth);
    expect(pose.updateMicrophone(1350, 0.9, "mic").expressionIndex).toBe(Face.Normal);
  });

  it.each([30, 60, 120])("closes four times in a second at %i fps", fps => {
    const pose = new AvatarPoseCoordinator(new ExpressionPipeline(createDefaultTuningProfile()));
    const transitions: Face[] = [];
    for (let i = 0; i < fps; i++) {
      const now = 1000 + i * 1000 / fps;
      const frame = i % 2
        ? pose.updateMicrophone(now, 0.9, "mic")
        : pose.updateCamera({ blendshapes: [], trackingFps: fps, detectMs: 0 }, now, 0.9, "mic");
      expect(frame.mapped.expressionIndex).toBe(Face.OpenMouth);
      expect(frame.microphoneMouthOpenSignal).toBe(true);
      if (transitions[transitions.length - 1] !== frame.expressionIndex) {
        transitions.push(frame.expressionIndex);
      }
    }
    expect(transitions).toEqual([6, 0, 6, 0, 6, 0, 6, 0, 6]);
  });

  it.each([[6, 0], [7, 1], [8, 2], [9, 3], [10, 4], [11, 5], [14, 12], [15, 13]])(
    "pairs %i with %i without changing the eyes", (open, closed) => {
      const cycle = new SpeechCycle();
      const frame = { ...speaking, expressionIndex: open };
      expect(cycle.update(frame, 0, "mic")).toBe(open);
      expect(cycle.update(frame, 159, "mic")).toBe(open);
      expect(cycle.update(frame, 160, "mic")).toBe(closed);
      expect(cycle.update(frame, 240, "mic")).toBe(open);
    },
  );

  it("respects camera priority, signal loss, source switches and pauses", () => {
    const cycle = new SpeechCycle();
    const jaw = { ...speaking, cameraMouthOpenSignal: true };
    cycle.update(speaking, 0, "max");
    expect(cycle.update(jaw, 170, "max")).toBe(Face.OpenMouth);
    expect(cycle.update(speaking, 180, "max")).toBe(Face.OpenMouth);
    expect(cycle.update(jaw, 350, "mic")).toBe(Face.OpenMouth);
    expect(cycle.update(jaw, 520, "mic")).toBe(Face.Normal);
    expect(cycle.update(jaw, 530, "camera")).toBe(Face.OpenMouth);
    cycle.update(speaking, 540, "mic");
    cycle.update({ ...speaking, microphoneMouthOpenSignal: false }, 690, "mic");
    expect(cycle.update(speaking, 710, "mic")).toBe(Face.OpenMouth);
    expect(cycle.update(speaking, 1110, "mic")).toBe(Face.OpenMouth);
    expect(cycle.update(speaking, 1280, "mic")).toBe(Face.Normal);
  });
});
