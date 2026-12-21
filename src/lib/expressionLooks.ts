import { FFLExpression as Face } from "./types";

export const EYE_STYLE_COUNT = 60;
export const EYE_SIZE_COUNT = 8;

export const emotions = [
  Face.Normal, Face.Smile, Face.Anger, Face.Sorrow, Face.Surprise,
] as const;
export type Emotion = typeof emotions[number];
export type Look = { face: Emotion; eyeType?: number; eyeScale?: number };
export type ExpressionLooks = Partial<Record<Emotion, Look>>;

function inRange(value: unknown, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= max;
}

export function parseLooks(value: unknown): ExpressionLooks {
  const looks: ExpressionLooks = {};
  if (!value || typeof value !== "object") return looks;
  for (const emotion of emotions) {
    const entry = (value as Record<number, unknown>)[emotion];
    if (!entry || typeof entry !== "object") continue;
    const { face, eyeType, eyeScale } = entry as Partial<Look>;
    const look: Look = { face: inRange(face, Face.Surprise) ? face : emotion };
    if (inRange(eyeType, EYE_STYLE_COUNT - 1)) look.eyeType = eyeType;
    if (inRange(eyeScale, EYE_SIZE_COUNT - 1)) look.eyeScale = eyeScale;
    if (look.face !== emotion || look.eyeType !== undefined || look.eyeScale !== undefined) {
      looks[emotion] = look;
    }
  }
  return looks;
}
