import { AnimationClip, AnimationMixer, Group, LoopOnce, Object3D, Quaternion, Vector3 } from "three";

class Joint {
  readonly sample = new Object3D();
  readonly rest: Quaternion;
  readonly origin: Vector3;
  constructor(readonly bone: Object3D) {
    this.rest = bone.quaternion.clone().normalize();
    this.sample.name = bone.name;
    this.origin = bone.position.clone();
    this.sample.position.copy(this.origin);
    this.sample.quaternion.copy(this.rest);
  }

  update(gesture: boolean, alpha: number) {
    const goal = gesture ? this.sample.quaternion : this.rest;
    this.bone.quaternion.slerp(goal, alpha);
    if (this.bone.name.startsWith("hand")) this.bone.position.lerp(gesture ? this.sample.position : this.origin, alpha);
  }
}

export class ArmMotion {
  // Sample on detached joints. Mixer stop/restore can never write to the live rig.
  private readonly samples = new Group();
  private readonly mixer = new AnimationMixer(this.samples);
  private readonly clips = new Map<string, AnimationClip>();
  private readonly joints: Joint[] = [];
  private remaining = 0;
  private settling = 0;

  constructor(model: Object3D, animations: AnimationClip[]) {
    for (const side of ["l", "r"]) {
      const names = [`arm_${side}1`, `arm_${side}2`, `wrist_${side}`, `elbow_${side}`, `shoulder_${side}`];
      const suffix = side.toUpperCase();
      const aliases = ["Arm_1_", "Arm_2_", "Wrist_", "Elbow_", "Shoulder_"];
      const bones = names.map((name, i) => model.getObjectByName(name) ?? model.getObjectByName(aliases[i] + suffix));
      for (const end of ["Ps", "Pg"]) {
        const hand = model.getObjectByName("hand" + suffix + end);
        if (!hand) continue;
        const joint = new Joint(hand);
        this.samples.add(joint.sample);
        this.joints.push(joint);
      }
      bones.forEach(bone => {
        if (!bone) return;
        const joint = new Joint(bone);
        this.samples.add(joint.sample);
        this.joints.push(joint);
      });
    }
    const bones = new Set(this.samples.children.map(bone => bone.name));
    for (const clip of animations) {
      if (!/^Pose\.\d+$/.test(clip.name)) continue;
      const tracks = clip.tracks.filter(t => {
        const [name, field] = t.name.split(".");
        return bones.has(name) && (field === "quaternion" || (field === "position" && name.startsWith("hand")));
      });
      if (tracks.length) this.clips.set(clip.name, new AnimationClip(clip.name, clip.duration, tracks));
    }
  }

  get poses() { return Array.from(this.clips.keys()); }

  play(name: string) {
    const clip = this.clips.get(name);
    if (!clip) return false;
    this.mixer.stopAllAction();
    const action = this.mixer.clipAction(clip).reset().setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.play();
    this.remaining = clip.duration < 0.15 ? 1.2 : clip.duration;
    return true;
  }

  update(dt: number) {
    const gesture = this.remaining > 0;
    if (gesture) {
      this.mixer.update(dt);
      this.remaining -= dt;
    }
    if (gesture) this.settling = 1;
    else if (this.settling <= 0) return;
    else this.settling -= dt;

    const alpha = this.settling <= 0 ? 1 : 1 - Math.exp(-dt / (gesture ? 0.045 : 0.085));
    for (const joint of this.joints) joint.update(gesture, alpha);
    if (gesture && this.remaining <= 0) this.mixer.stopAllAction();
  }

  reset() {
    this.mixer.stopAllAction();
    this.remaining = this.settling = 0;
    for (const joint of this.joints) {
      joint.bone.quaternion.copy(joint.rest);
      if (joint.bone.name.startsWith("hand")) joint.bone.position.copy(joint.origin);
    }
  }

  dispose() {
    this.reset();
    this.mixer.uncacheRoot(this.samples);
  }
}
