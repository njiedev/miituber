import { AnimationClip, InterpolateLinear, LinearInterpolant, QuaternionKeyframeTrack } from "three";

// The pack stores slightly non-unit keys. OpenMii's Three r173 keeps them
// verbatim at key times and uses spherical weights even for small angles.
// Normalizing a key changes the skin matrices, especially at distal joints.
class PackRotation extends LinearInterpolant {
  interpolate_(next: number, start: number, time: number, end: number) {
    const values = this.sampleValues as Float32Array;
    const out = this.resultBuffer;
    const a = (next - 1) * 4, b = next * 4;
    let dot = 0, identical = true;
    for (let i = 0; i < 4; i++) {
      dot += values[a+i] * values[b+i];
      if (values[a+i] !== values[b+i]) identical = false;
    }
    const t = (time - start) / (end - start);
    if (t === 0 || t === 1 || identical) {
      const key = t === 1 ? b : a;
      for (let i = 0; i < 4; i++) out[i] = values[key+i];
      return out;
    }

    const sinSquared = 1 - dot * dot;
    let left = 1 - t, right = t;
    if (sinSquared > Number.EPSILON) {
      const sin = Math.sqrt(sinSquared);
      const angle = Math.atan2(sin, Math.abs(dot));
      left = Math.sin(left * angle) / sin;
      right = Math.sin(right * angle) / sin;
    }
    if (dot < 0) right = -right;
    let lengthSquared = 0;
    for (let i = 0; i < 4; i++) {
      out[i] = values[a+i] * left + values[b+i] * right;
      lengthSquared += out[i] * out[i];
    }
    if (sinSquared <= Number.EPSILON) {
      const inverseLength = 1 / Math.sqrt(lengthSquared);
      for (let i = 0; i < 4; i++) out[i] *= inverseLength;
    }
    return out;
  }
}

export function preparePackMotion(clip: AnimationClip) {
  for (const track of clip.tracks) {
    if (!(track instanceof QuaternionKeyframeTrack) || track.getInterpolation() !== InterpolateLinear) continue;
    track.InterpolantFactoryMethodLinear = function (result) {
      return new PackRotation(this.times, this.values, 4, result);
    };
    track.setInterpolation(InterpolateLinear);
  }
}
