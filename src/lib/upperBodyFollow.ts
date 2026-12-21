import * as THREE from "three";
import type { HeadRotation } from "./types";

export class UpperBodyFollow {
  private readonly rest: THREE.Quaternion;
  private readonly lastApplied = new THREE.Quaternion();
  private readonly before = new THREE.Quaternion();
  private readonly after = new THREE.Quaternion();
  private readonly turn = new THREE.Quaternion();
  private readonly euler = new THREE.Euler();
  private yaw = 0;
  private phase = 0;
  private sway = 0;
  private previousYaw = 0;

  constructor(
    private readonly chest: THREE.Object3D,
    private readonly headBone: THREE.Object3D,
    private readonly head: THREE.Object3D,
  ) {
    this.rest = chest.quaternion.clone();
    this.lastApplied.copy(this.rest);

  }

  update(rotation: HeadRotation, trackedYaw: number, enabled: boolean, dt: number, intensity = 100, idle = 0) {
    const strength = normalizeBodyIntensity(intensity) / 100;
    const target = enabled && Number.isFinite(trackedYaw)
      ? THREE.MathUtils.clamp(trackedYaw * 0.25 * strength, -14 * strength, 14 * strength)
      : 0;
    this.yaw += (target - this.yaw) * (1 - Math.exp(-Math.max(0, dt) / 0.18));
    if (!enabled) this.yaw = 0;

    if (!idle) {
      this.sway = 0;
    } else if (dt > 0) {
      const yaw = Number.isFinite(trackedYaw) ? trackedYaw : 0;
      const moving = Math.abs(yaw - this.previousYaw) / dt > 8 || Math.abs(yaw) > 12;
      this.previousYaw = yaw;
      this.phase = (this.phase + dt * 1.35) % (2 * Math.PI);
      this.sway += ((moving ? 0 : 1) - this.sway) * (1 - Math.exp(-dt / (moving ? 0.12 : 0.8)));
    }
    const idleYaw = 2.5 * idle * this.sway * Math.sin(this.phase);
    const idleLean = 1.6 * idle * this.sway * Math.cos(this.phase);
    // A clip may have written a new chest pose since the last tracker
    // update. Only remove our own previous turn, never the clip rotation.
    if (!this.chest.quaternion.equals(this.lastApplied)) this.rest.copy(this.chest.quaternion);
    this.chest.quaternion.copy(this.rest);
    this.headBone.getWorldQuaternion(this.before);
    const twist = THREE.MathUtils.degToRad(this.yaw + idleYaw);
    const sideRig = this.chest.name === "Spine_2";
    this.turn.setFromEuler(this.euler.set(
      sideRig ? twist : 0,
      sideRig ? 0 : twist,
      THREE.MathUtils.degToRad(idleLean),
    ));
    this.chest.quaternion.premultiply(this.turn);
    this.lastApplied.copy(this.chest.quaternion);
    this.headBone.getWorldQuaternion(this.after);
    this.head.quaternion.setFromEuler(this.euler.set(
      THREE.MathUtils.degToRad(rotation.pitch),
      THREE.MathUtils.degToRad(rotation.yaw),
      THREE.MathUtils.degToRad(rotation.roll),
    ));
    this.head.quaternion.premultiply(this.after.invert().multiply(this.before));
  }
}

export function normalizeBodyIntensity(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value)
    ? THREE.MathUtils.clamp(value, 0, 500)
    : 100;
}

export function idleStrength(value: unknown): number {
  return value === 0.5 || value === 1 || value === 2 ? value : 0;
}
