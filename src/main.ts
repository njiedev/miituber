import { HAT_CATALOG } from "./lib/miicCatalog";
import { ghostPreviewEnabled } from "./lib/creatorGhost";
import { idleStrength } from "./lib/upperBodyFollow";
import { parseBodyStyle } from "./lib/bodyStyle";
import { localHat, MODERN_HAT_COUNT } from "./lib/hatPack";
import { bundledMaskCount, decodeMasks, readMasks, saveMasks } from "./lib/shineMasks";
import { hasOutfit } from "./lib/wardrobe";
import { hasClothes, packStyles } from "./lib/bodyPack";
import { loadCreatorAssets } from "./lib/creatorAssets";
import type { BodyStyle } from "./lib/bodyModel";
import { normalizeBodyIntensity } from "./lib/upperBodyFollow";
import { loadFflContext } from "./lib/resourceSetup";
import {
  averageBlendshapeSamples,
  ExpressionPipeline,
  resolveMouthOpenSource,
  type MouthOpenSource,
  zeroExpressionScores,
  zeroExpressionSignals,
} from "./lib/expressionPipeline";
import { FaceTracker, type FaceTrackerFrame } from "./lib/faceTracker";
import { MouseTracker } from "./lib/mouseTracker";
import { AvatarPoseCoordinator } from "./lib/avatarPoseCoordinator";
import {
  AutoBlinker,
  type AutoBlinkOptions,
  type BlinkMode,
  DEFAULT_BLINK_MODE,
  isBlinkMode,
  normalizeAutoBlinkOptions,
  usesAutoBlink,
  withBlink,
} from "./lib/autoBlink";
import { LipSyncEnvelope, rootMeanSquare } from "./lib/lipSync";
import { AvatarScene, type AvatarBackground } from "./lib/scene";
import type { FFLContext } from "./lib/fflRenderer";
import { parseMiiImport, UnsupportedMiiFormatError } from "./lib/miiData";
import { renderMiiThumbnailDataUrl } from "./lib/miiThumbnail";
import {
  friendlyErrorMessage,
  mediaErrorCode,
  reportAppError,
  type AppErrorCode,
} from "./lib/appDiagnostics";

let fflContextPromise: Promise<FFLContext> | null = null;

function getFflContext(): Promise<FFLContext> {
  return fflContextPromise ??= loadFflContext(isRunningInTauri()).catch((error) => {
    fflContextPromise = null;
    throw error;
  });
}

function isRunningInTauri(): boolean {
  return "__TAURI_INTERNALS__" in window;
}

import {
  FFLExpression,
  FFL_EXPRESSION_LABELS,
  type BlendshapeCategory,
  type ExpressionScores,
  type ExpressionSignals,
  type HeadRotation,
} from "./lib/types";
import {
  createDefaultTuningProfile,
  normalizeTuningProfile,
  oneEuroParamsFromSmoothing,
  parseTuningProfileJson,
  serializeTuningProfile,
  SIGNAL_NAMES,
  smoothingFromOneEuroParams,
  type SignalName,
  type TuningProfile,
} from "./lib/tuningProfile";
import {
  addAvatar,
  getAvatar,
  readLibrary,
  removeAvatar,
  renameAvatar,
  sanitizeName,
  setAvatarThumbnail,
  setAvatarExpressions,
  type LibraryAvatar,
} from "./lib/avatarLibrary";
import {
  readTourState,
  shouldAutoStart,
  TOUR_CHAPTERS,
  TourController,
  writeTourState,
  type TourChapterId,
} from "./lib/tour";
import { TourPresenter } from "./lib/tourPresenter";
import {
  AUTO_BLINK_OPTIONS_STORAGE_KEY,
  BLINK_MODE_STORAGE_KEY,
  IDLE_SWAY_STORAGE_KEY,
  BODY_STYLE_STORAGE_KEY,
  BODY_VISIBLE_STORAGE_KEY,
  UPPER_BODY_FOLLOW_STORAGE_KEY,
  UPPER_BODY_INTENSITY_STORAGE_KEY,
  MIRROR_TRACKING_STORAGE_KEY,
  CREATOR_NATIVE_GEOMETRY_KEY,
  readBooleanPreference,
  readJsonPreference,
  readStringPreference,
  SHADING_STYLE_STORAGE_KEY,
  BODY_MODEL_STORAGE_KEY,
  SHOW_DEBUG_INFO_STORAGE_KEY,
  TRACKING_SOURCE_STORAGE_KEY,
  writeBooleanPreference,
  writeJsonPreference,
  writeStringPreference,
} from "./lib/preferences";
import {
  DEFAULT_SHADING_STYLE,
  isShadingStyle,
  type ShadingStyle,
} from "./lib/shadingStyle";
import {
  expressionLabel,
  formatChannels,
  formatExpressionScores,
  formatScore,
  formatTopBlendshapes,
} from "./lib/debugFormat";
import { clamp01, clampNumber } from "./lib/math";
import {
  EYE_SIZE_COUNT,
  EYE_STYLE_COUNT,
  emotions,
  parseLooks,
  type Emotion,
  type ExpressionLooks,
  type Look,
} from "./lib/expressionLooks";
import { wireInspector } from "./lib/inspector";
import { TuningProfileStore } from "./lib/tuningProfileStore";
import { createUpdateExperience } from "./lib/updateExperience";
import {
  ErrorSpeaker,
  miiAvatarLoadErrorLine,
  miiCameraErrorLine,
  miiMicrophoneErrorLine,
  type MiiErrorLine,
} from "./lib/errorSpeaker";

const AUTO_BLINK_TICK_MS = 30;
const BLINK_MODE_HINTS: Record<BlinkMode, string> = {
  camera: "Your Mii blinks only when you blink.",
  both: "Adds natural blinks and hides quick camera blinks. Eyes you hold closed still show.",
  auto: "Ignores the camera for your eyes. Try this if glasses or glare cause false blinks.",
};

const searchParams = new URLSearchParams(window.location.search);

const fileInput = document.querySelector<HTMLInputElement>("#mii-file");
const statusEl = document.querySelector<HTMLElement>("#status");
const viewerCanvas = document.querySelector<HTMLCanvasElement>("#mii-viewer");
const appShellEl = document.querySelector<HTMLElement>(".app-shell");
const tourRootEl = document.querySelector<HTMLElement>("#tour-root");
const tourReplayButton =
  document.querySelector<HTMLButtonElement>("#tour-replay-button");
const backToLibraryButton =
  document.querySelector<HTMLButtonElement>("#back-to-library");
const workspaceAvatarNameEl = document.querySelector<HTMLElement>(
  "#workspace-avatar-name",
);
const isolateCaptureButton = document.querySelector<HTMLButtonElement>(
  "#isolate-capture-button",
);
const avatarGridEl = document.querySelector<HTMLElement>("#avatar-grid");
const addAvatarTile = document.querySelector<HTMLButtonElement>("#add-avatar-tile");
const importModal = document.querySelector<HTMLElement>("#import-modal");
const importClose = document.querySelector<HTMLButtonElement>("#import-close");
const importCancel = document.querySelector<HTMLButtonElement>("#import-cancel");
const importPick = document.querySelector<HTMLButtonElement>("#import-pick");
const importPreviewEl = document.querySelector<HTMLElement>("#import-preview");
const importNameInput = document.querySelector<HTMLInputElement>("#import-name");
const importStatusEl = document.querySelector<HTMLElement>("#import-status");
const importSaveButton = document.querySelector<HTMLButtonElement>("#import-save");
const emptyPreviewEl = document.querySelector<HTMLElement>(".empty-preview");
const previewFrameEl = document.querySelector<HTMLElement>(".preview-frame");
const expressionSelect = document.querySelector<HTMLSelectElement>("#expression-select");
const upperBodyIntensityInput = document.querySelector<HTMLInputElement>("#upper-body-intensity");
const upperBodyIntensityValue = document.querySelector<HTMLOutputElement>("#upper-body-intensity-value");
const upperBodyFollowInput = document.querySelector<HTMLInputElement>("#upper-body-follow");
const bodyStyleSelect = document.querySelector<HTMLSelectElement>("#body-style-select");
const bodyModelSelect = document.querySelector<HTMLSelectElement>("#body-model-select");
const bodyVisibleInput = document.querySelector<HTMLInputElement>("#body-visible");
const blinkModeSelect = document.querySelector<HTMLSelectElement>("#blink-mode")!;
const blinkModeHintEl = document.querySelector<HTMLElement>("#blink-mode-hint");
const blinkModeFieldEl = document.querySelector<HTMLElement>("#blink-mode-field");
const blinkRateInput = document.querySelector<HTMLInputElement>("#blink-rate");
const blinkRateValueEl = document.querySelector<HTMLOutputElement>("#blink-rate-value");
const blinkDurationInput = document.querySelector<HTMLInputElement>("#blink-duration");
const blinkDurationValueEl = document.querySelector<HTMLOutputElement>(
  "#blink-duration-value",
);
const mirrorTrackingInput = document.querySelector<HTMLInputElement>("#mirror-tracking");
const shadingStyleSelect = document.querySelector<HTMLSelectElement>(
  "#shading-style-select",
);
const transparentBackgroundInput = document.querySelector<HTMLInputElement>(
  "#transparent-background",
);
const isolateHintEl = document.querySelector<HTMLElement>("#isolate-hint");
const backgroundColorInput =
  document.querySelector<HTMLInputElement>("#background-color");
const startTrackingButton = document.querySelector<HTMLButtonElement>(
  "#start-tracking-button",
);
const stopTrackingButton = document.querySelector<HTMLButtonElement>(
  "#stop-tracking-button",
);
const trackingStatusEl = document.querySelector<HTMLElement>("#tracking-status");
const cameraSelect = document.querySelector<HTMLSelectElement>("#camera-select");
const trackingSources = Array.from(
  document.querySelectorAll<HTMLInputElement>('input[name="tracking-source"]'),
);
const cameraTrackingFieldsEl = document.querySelector<HTMLElement>(
  "#camera-tracking-fields",
);
const mouseTrackingNoteEl = document.querySelector<HTMLElement>("#mouse-tracking-note");
const trackingFpsSelect = document.querySelector<HTMLSelectElement>(
  "#tracking-fps-select",
);
const debugExpressionEl = document.querySelector<HTMLElement>("#debug-expression");
const debugChannelsEl = document.querySelector<HTMLElement>("#debug-channels");
const debugHeadRotationEl =
  document.querySelector<HTMLElement>("#debug-head-rotation");
const debugTrackingFpsEl = document.querySelector<HTMLElement>("#debug-tracking-fps");
const debugRenderFpsEl = document.querySelector<HTMLElement>("#debug-render-fps");
const debugDetectMsEl = document.querySelector<HTMLElement>("#debug-detect-ms");
const debugExpressionScoresEl = document.querySelector<HTMLElement>(
  "#debug-expression-scores",
);
const debugTopBlendshapesEl = document.querySelector<HTMLElement>(
  "#debug-top-blendshapes",
);
const debugHoldMsEl = document.querySelector<HTMLElement>("#debug-hold-ms");
const debugHoldMeterEl = document.querySelector<HTMLElement>("#debug-hold-meter");
const debugBlendshapeCountEl = document.querySelector<HTMLElement>(
  "#debug-blendshape-count",
);
const debugBlendshapeBarsEl = document.querySelector<HTMLElement>(
  "#debug-blendshape-bars",
);
const calibrationStatusEl = document.querySelector<HTMLElement>(
  "#calibration-status",
);
const calibrateButton = document.querySelector<HTMLButtonElement>("#calibrate-button");
const resetProfileButton = document.querySelector<HTMLButtonElement>(
  "#reset-profile-button",
);
const saveProfileButton =
  document.querySelector<HTMLButtonElement>("#save-profile-button");
const loadProfileButton =
  document.querySelector<HTMLButtonElement>("#load-profile-button");
const tuningStorageNoteEl = document.querySelector<HTMLElement>(
  "#tuning-storage-note",
);
const signalTuningControlsEl = document.querySelector<HTMLElement>(
  "#signal-tuning-controls",
);
const oneEuroSmoothingInput = document.querySelector<HTMLInputElement>(
  "#one-euro-smoothing",
);
const oneEuroSmoothingValueEl = document.querySelector<HTMLOutputElement>(
  "#one-euro-smoothing-value",
);
const HEAD_ROTATION_AXES = ["pitch", "roll", "yaw"] as const;
const headRotationOffsetControls = HEAD_ROTATION_AXES.map((axis) => ({
  axis,
  input: document.querySelector<HTMLInputElement>(`#head-rot-${axis}-offset`),
  valueEl: document.querySelector<HTMLOutputElement>(
    `#head-rot-${axis}-offset-value`,
  ),
}));
const showDebugInfoInput =
  document.querySelector<HTMLInputElement>("#show-debug-info");
const advancedDebugInfoEl = document.querySelector<HTMLElement>(
  "#advanced-debug-info",
);
const minimumHoldMsInput =
  document.querySelector<HTMLInputElement>("#minimum-hold-ms");
const micMouthTuningControlEl = document.querySelector<HTMLElement>(
  "#mic-mouth-tuning-control",
);
const microphoneSelect =
  document.querySelector<HTMLSelectElement>("#microphone-select");
const mouthSourceSelect =
  document.querySelector<HTMLSelectElement>("#mouth-source-select");
const startLipSyncButton =
  document.querySelector<HTMLButtonElement>("#start-lip-sync-button");
const calibrateLipSyncButton = document.querySelector<HTMLButtonElement>(
  "#calibrate-lip-sync-button",
);
const stopLipSyncButton =
  document.querySelector<HTMLButtonElement>("#stop-lip-sync-button");
const lipSyncStatusEl = document.querySelector<HTMLElement>("#lip-sync-status");
const debugLipSyncMouthEl = document.querySelector<HTMLElement>(
  "#debug-lip-sync-mouth",
);
const libraryActionModal =
  document.querySelector<HTMLElement>("#library-action-modal");
const libraryActionTitle =
  document.querySelector<HTMLElement>("#library-action-title");
const libraryActionClose =
  document.querySelector<HTMLButtonElement>("#library-action-close");
const libraryActionBody =
  document.querySelector<HTMLElement>("#library-action-body");
const libraryActionFooter =
  document.querySelector<HTMLElement>("#library-action-footer");
let pendingImport: { slot: number; bytes: number[]; thumbnailDataUrl: string | null } | null = null;
let currentAvatarId: string | null = null;
let avatarLoaded = false;
let avatarHasExpressionVariants = false;
let tracking = false;
let tuningProfile = createDefaultTuningProfile();
const tuningProfileStore = new TuningProfileStore(isRunningInTauri());
let calibrationSession: CalibrationSession | null = null;
let latestExpressionScores: ExpressionScores = zeroExpressionScores();
let latestExpressionSignals: ExpressionSignals = zeroExpressionSignals();
let latestCameraMouthScore = 0;
let latestCameraMouthSignal = false;
let latestMicrophoneMouthScore = 0;
let latestMicrophoneMouthSignal = false;
let isolateMode = false;
let currentAvatarPose: AvatarPose = {
  expressionIndex: FFLExpression.Normal,
  headRotation: { pitch: 0, yaw: 0, roll: 0 },
};
let baseExpressionIndex: number = FFLExpression.Normal;
const autoBlinker = new AutoBlinker();
let blinkMode: BlinkMode = DEFAULT_BLINK_MODE;
let autoBlinkClosed = false;
// When the tracker loses the face, hold the last pose briefly (so blinks of
// detection don't move the avatar), then ease the head back to neutral.
// NOTE: must be declared before the module-level init call below runs
// resetAvatarTrackingState(), which writes faceLostAt.
const FACE_LOST_HOLD_MS = 1000;
const FACE_LOST_EASE_TAU_MS = 700;
let faceLostAt: number | null = null;
let faceLostLastFrameAt = 0;
let lipSyncContext: AudioContext | null = null;
let lipSyncStream: MediaStream | null = null;
let lipSyncAnimationId: number | null = null;
let lipSyncMouthScore = 0;
let lipSyncRawRms = 0;
let lipSyncCalibrationSession: LipSyncCalibrationSession | null = null;
let microphoneAvailable = true;
const lipSyncEnvelope = new LipSyncEnvelope();
let activeTourController: TourController | null = null;
let activeTourPresenter: TourPresenter | null = null;
let activeTourChapterId: TourChapterId | null = null;
let errorSpeaker: ErrorSpeaker | null = null;
let rendererPrewarmFinished = false;
const updateExperience = createUpdateExperience({
  isTauri: isRunningInTauri(),
  devPanelEnabled: import.meta.env.DEV && searchParams.get("test-updates") === "1",
  onModalOpen: endActiveTour,
  onIdle: () => {
    if (!rendererPrewarmFinished) return;
    startTourIfNeeded(appShellEl?.classList.contains("mode-workspace") ? "workspace" : "library");
  },
});

type CalibrationSession = {
  startedAt: number;
  samples: BlendshapeCategory[][];
};

type LipSyncCalibrationSession = {
  startedAt: number;
  rmsSamples: number[];
};

type AvatarPose = {
  expressionIndex: number;
  headRotation: HeadRotation;
};

function setStatus(message: string, tone: "idle" | "error" | "success" = "idle") {
  if (!statusEl) return;

  statusEl.textContent = message;
  statusEl.dataset.tone = tone;
}

function setTrackingStatus(
  message: string,
  tone: "idle" | "error" | "success" = "idle",
) {
  if (!trackingStatusEl) return;

  trackingStatusEl.textContent = message;
  trackingStatusEl.dataset.tone = tone;
}

function setCalibrationStatus(
  message: string,
  tone: "idle" | "error" | "success" = "idle",
) {
  if (!calibrationStatusEl) return;

  calibrationStatusEl.textContent = message;
  calibrationStatusEl.dataset.tone = tone;
}

function setLipSyncStatus(
  message: string,
  tone: "idle" | "error" | "success" = "idle",
) {
  if (!lipSyncStatusEl) return;

  lipSyncStatusEl.textContent = message;
  lipSyncStatusEl.dataset.tone = tone;
}

function userFacingError(
  code: AppErrorCode,
  error: unknown,
  context: Record<string, unknown> = {},
): string {
  reportAppError(code, error, context);
  return friendlyErrorMessage(code);
}

function logRenderEvent(message: string, details: Record<string, unknown> = {}) {
  console.info(`[MiiTuber] ${message}`, details);
}

function setTrackingButtons() {
  if (startTrackingButton) {
    startTrackingButton.hidden = tracking;
    startTrackingButton.disabled =
      !avatarLoaded || !avatarHasExpressionVariants || tracking;
  }

  if (stopTrackingButton) {
    stopTrackingButton.hidden = !tracking;
    stopTrackingButton.disabled = !tracking;
  }

  if (trackingFpsSelect) {
    trackingFpsSelect.disabled = tracking;
  }

  for (const input of trackingSources) input.disabled = tracking;
}

type TrackingSource = "camera" | "mouse";

function getTrackingSource(): TrackingSource {
  return trackingSources.some(input => input.checked && input.value === "mouse") ? "mouse" : "camera";
}

function showTrackingSourceFields(source: TrackingSource) {
  if (cameraTrackingFieldsEl) cameraTrackingFieldsEl.hidden = source !== "camera";
  if (mouseTrackingNoteEl) mouseTrackingNoteEl.hidden = source !== "mouse";
  if (blinkModeFieldEl) blinkModeFieldEl.hidden = source !== "camera";
}

function getTrackingFps() {
  const fps = Number(trackingFpsSelect?.value ?? "60");
  return Number.isFinite(fps) && fps > 0 ? fps : 60;
}

function setLipSyncButtons(running = lipSyncContext !== null) {
  if (startLipSyncButton) {
    startLipSyncButton.hidden = running;
    startLipSyncButton.disabled = running || !microphoneAvailable;
  }
  if (calibrateLipSyncButton) calibrateLipSyncButton.disabled = !running;
  if (stopLipSyncButton) {
    stopLipSyncButton.hidden = !running;
    stopLipSyncButton.disabled = !running;
  }
  if (microphoneSelect) microphoneSelect.disabled = running;
}

function setDebugValues(
  expressionIndex: number,
  channels: string,
  holdMs: number,
  headRotation: { pitch: number; yaw: number; roll: number },
  fps: number,
  detectMs: number = 0,
  scores: string = "smile 0.00, mouth 0.00",
  topBlendshapes: string = "none",
) {
  if (debugExpressionEl) {
    debugExpressionEl.textContent = expressionLabel(expressionIndex);
  }
  if (debugChannelsEl) debugChannelsEl.textContent = channels;
  if (debugHeadRotationEl) {
    debugHeadRotationEl.textContent = [
      Math.round(headRotation.pitch),
      Math.round(headRotation.yaw),
      Math.round(headRotation.roll),
    ].join(" / ");
  }
  if (debugTrackingFpsEl) debugTrackingFpsEl.textContent = String(Math.round(fps));
  if (debugDetectMsEl) {
    debugDetectMsEl.textContent = `${Math.round(detectMs)} ms`;
  }
  if (debugExpressionScoresEl) debugExpressionScoresEl.textContent = scores;
  if (debugTopBlendshapesEl) debugTopBlendshapesEl.textContent = topBlendshapes;
  if (debugHoldMsEl) debugHoldMsEl.textContent = `${Math.round(holdMs)} ms`;
  if (debugHoldMeterEl) {
    const holdTotal = Math.max(1, tuningProfile.minimumHoldMs);
    debugHoldMeterEl.style.setProperty(
      "--hold-progress",
      String(clamp01(1 - holdMs / holdTotal) * 100),
    );
  }
}

function setLipSyncDebugValue(score: number) {
  if (debugLipSyncMouthEl) debugLipSyncMouthEl.textContent = score.toFixed(2);
}




function renderBlendshapeBars(
  rawBlendshapes: BlendshapeCategory[],
  smoothedBlendshapes: BlendshapeCategory[] = rawBlendshapes,
) {
  if (debugBlendshapeCountEl) {
    debugBlendshapeCountEl.textContent = `${rawBlendshapes.length} / 52`;
  }

  if (!debugBlendshapeBarsEl) return;

  if (rawBlendshapes.length === 0) {
    debugBlendshapeBarsEl.textContent =
      "Start tracking to inspect raw vs smoothed MediaPipe face sliders.";
    return;
  }

  const smoothedScores = new Map(
    smoothedBlendshapes.map(({ categoryName, score }) => [categoryName, score]),
  );
  const fragment = document.createDocumentFragment();
  for (const { categoryName, score } of rawBlendshapes) {
    const smoothedScore = smoothedScores.get(categoryName) ?? score;
    const row = document.createElement("div");
    row.className = "blendshape-row";

    const name = document.createElement("span");
    name.className = "blendshape-name";
    name.title = categoryName;
    name.textContent = categoryName;

    const value = document.createElement("span");
    value.className = "blendshape-score";
    value.textContent = `${formatScore(score)} / ${formatScore(smoothedScore)}`;

    const rawMeter = document.createElement("div");
    rawMeter.className = "blendshape-meter";
    rawMeter.style.setProperty("--raw-score", String(clamp01(score)));
    rawMeter.append(document.createElement("span"));

    const smoothedMeter = document.createElement("div");
    smoothedMeter.className = "blendshape-meter blendshape-meter--smoothed";
    smoothedMeter.style.setProperty("--smoothed-score", String(clamp01(smoothedScore)));
    smoothedMeter.append(document.createElement("span"));

    row.append(name, value, rawMeter, smoothedMeter);
    fragment.append(row);
  }

  debugBlendshapeBarsEl.replaceChildren(fragment);
}




if (!viewerCanvas) {
  throw new Error("Missing #mii-viewer canvas");
}
const canvas = viewerCanvas;
const avatarScene = new AvatarScene(canvas, {
  onRig(style, poses) {
    const previous = gesture.value;
    gesture.replaceChildren(...poses.map(name => new Option(name.replace("Pose.", "Pose "), name)));
    if (poses.includes(previous)) gesture.value = previous;
    else if (poses.includes("Pose.03")) gesture.value = "Pose.03";
    if (bodyStyleSelect) bodyStyleSelect.closest("label")!.hidden = style !== "stock";
    syncMotionControls();
  },
  onRenderFps: (fps) => {
    if (debugRenderFpsEl) debugRenderFpsEl.textContent = String(Math.round(fps));
  },
});
const idleSway = document.querySelector<HTMLSelectElement>("#idle-sway")!;
const gesture = document.querySelector<HTMLSelectElement>("#arm-gesture")!;
const playGesture = document.querySelector<HTMLButtonElement>("#play-gesture")!;
function syncMotionControls() {
  const hidden = !bodyVisibleInput?.checked;
  idleSway.disabled = hidden;
  gesture.disabled = playGesture.disabled = hidden || !gesture.options.length;
}

const faceTracker = new FaceTracker();
const mouseTracker = new MouseTracker();
const expressionPipeline = new ExpressionPipeline(tuningProfile);
const avatarPoseCoordinator = new AvatarPoseCoordinator(expressionPipeline);
microphoneSelect?.addEventListener("change", () => avatarPoseCoordinator.speech.reset());
mouthSourceSelect?.addEventListener("change", () => {
  avatarPoseCoordinator.speech.reset();
  if (lipSyncContext) {
    const frame = avatarPoseCoordinator.updateMicrophone(
      performance.now(), getExternalMouthOpenScore(), getMouthOpenSource(),
    );
    applyCoordinatedAvatarPose(frame, "microphone");
  }
});

window.addEventListener("resize", () => {
  avatarScene.resize();
});

const editor = document.querySelector<HTMLDetailsElement>("#expression-editor")!;
const fields = editor.querySelector("fieldset")!;
const editEmotion = fields.querySelector<HTMLSelectElement>("#edit-emotion")!;
const editFace = fields.querySelector<HTMLSelectElement>("#edit-face")!;
const editEyes = fields.querySelector<HTMLSelectElement>("#edit-eyes")!;
const editSize = fields.querySelector<HTMLSelectElement>("#edit-size")!;
const editStatus = editor.querySelector("[role=status]")!;
let looks: ExpressionLooks = {};
for (const emotion of emotions) {
  for (const select of [editEmotion, editFace]) {
    select.add(new Option(FFL_EXPRESSION_LABELS[emotion], String(emotion)));
  }
}
for (const select of [editEyes, editSize]) {
  select.add(new Option("Original", ""));
  const count = select === editEyes ? EYE_STYLE_COUNT : EYE_SIZE_COUNT;
  for (let i = 0; i < count; i++) select.add(new Option(String(i + 1), String(i)));
}

function showLook() {
  const emotion = Number(editEmotion.value) as Emotion;
  const look = looks[emotion];
  editFace.value = String(look?.face ?? emotion);
  editEyes.value = String(look?.eyeType ?? "");
  editSize.value = String(look?.eyeScale ?? "");
  if (editor.open && !tracking && !lipSyncContext && avatarLoaded) {
    const open = baseExpressionIndex === emotion + FFLExpression.OpenMouth;
    applyExpressionPose(open ? baseExpressionIndex : emotion, currentAvatarPose.headRotation);
  }
}

editor.addEventListener("toggle", () => {
  const panel = editor.closest<HTMLElement>(".inspector-panel")!;
  if (editor.open && !panel.hidden) {
    showLook();
  }
});
editEmotion.addEventListener("change", showLook);
for (const select of [editFace, editEyes, editSize]) {
  select.addEventListener("change", () => void saveLook(false));
}
fields.querySelector("button")!.addEventListener("click", () => void saveLook(true));

async function saveLook(reset: boolean) {
  const id = currentAvatarId;
  if (!id || fields.disabled) return;
  const emotion = Number(editEmotion.value) as Emotion;
  const look: Look = reset ? { face: emotion } : {
    face: Number(editFace.value) as Emotion,
    eyeType: editEyes.value === "" ? undefined : Number(editEyes.value),
    eyeScale: editSize.value === "" ? undefined : Number(editSize.value),
  };
  fields.disabled = true;
  editStatus.textContent = "";
  try {
    await avatarScene.setLook(emotion, look);
    if (id !== currentAvatarId) return;
    const next = parseLooks({ ...looks, [emotion]: look });
    try {
      setAvatarExpressions(getLibraryStorage(), id, next);
    } catch (error) {
      await avatarScene.setLook(emotion, looks[emotion] ?? { face: emotion });
      throw error;
    }
    looks = next;
  } catch {
    if (id === currentAvatarId) editStatus.textContent = "Could not save this expression.";
  } finally {
    if (id === currentAvatarId) {
      fields.disabled = false;
      showLook();
    }
  }
}

void initializeMainWindow();

async function initializeMainWindow() {
  const assetsReady = loadCreatorAssets().catch(error => {
    console.warn("Could not load bundled Creator assets", error);
    return null;
  });
  await initializeTuningProfilePersistence();
  populateExpressionSelect();
  populateTuningControls();
  updateAvatarBackground();
  initializeBodyVisibleToggle();
  const hasCreatorAssets = await assetsReady;
  if (hasCreatorAssets) {
    hatStatus.textContent = MODERN_HAT_COUNT + " of " + MODERN_HAT_COUNT + " hats included";
    for (const [value, label] of Object.entries(packStyles)) bodyModelSelect?.add(new Option(label, value));
    if (!readStringPreference(BODY_MODEL_STORAGE_KEY)) writeStringPreference(BODY_MODEL_STORAGE_KEY, "miitomo");
    showMaskCount();
  } else {
    const builtInHats = Object.keys(HAT_CATALOG).length;
    hatStatus.textContent = hasCreatorAssets === null
      ? "Could not load extra Creator assets. Using built-in models."
      : builtInHats + " hats included";
  }
  if (isRunningInTauri() && readJsonPreference(CREATOR_NATIVE_GEOMETRY_KEY) === null) {
    writeBooleanPreference(CREATOR_NATIVE_GEOMETRY_KEY, true);
  }
  for (const [id, key] of [["creator-ghost", "miituber.creatorGhost.v1"], ["creator-native", CREATOR_NATIVE_GEOMETRY_KEY]]) {
    const control = document.getElementById(id) as HTMLInputElement;
    control.checked = readBooleanPreference(key, false);
    control.onchange = async () => {
      control.disabled = true;
      writeBooleanPreference(key, control.checked);
      try { await avatarScene.refreshLocalAssets(); }
      catch { control.checked = !control.checked; writeBooleanPreference(key, control.checked); setStatus("Could not apply renderer setting.", "error"); }
      finally { control.disabled = false; }
    };
  }
  const bodyStyle = savedBodyStyle();
  if (bodyModelSelect) bodyModelSelect.value = bodyStyle;
  void avatarScene.setBodyStyle(bodyStyle);
  initializeAutoBlink();
  initializeMirrorTracking();
  initializeTrackingSource();
  initializeShadingStyle();
  initializeDebugInfoToggle();
  resetAvatarTrackingState();
  setTrackingButtons();
  setLipSyncButtons();
  setLipSyncDebugValue(0);
  setAppMode("library");
  renderLibraryGrid();
  wireLibraryControls();
  wireTourControls();
  navigator.mediaDevices?.addEventListener("devicechange", () => {
    void refreshCameraList();
  });
  void refreshCameraList();
  void updateExperience.start();
  void refreshMicrophoneList();
  // Warm the renderer first: on first run this raises the blocking resource
  // gate. The library tour starts only after the resource is present, keeping
  // the tour from appearing behind the gate.
  void getFflContext().then(() => {
    rendererPrewarmFinished = true;
    startTourIfNeeded("library");
  }).catch((error) => {
    console.error("[MiiTuber] FFL renderer warm-up failed", error);
  });
}

function setAvatarPose(expressionIndex: number, headRotation: HeadRotation) {
  baseExpressionIndex = expressionIndex;
  const displayedExpressionIndex = autoBlinkClosed
    ? withBlink(expressionIndex)
    : expressionIndex;
  currentAvatarPose = { expressionIndex: displayedExpressionIndex, headRotation };
  avatarScene.setExpression(displayedExpressionIndex);
  avatarScene.setHeadRotation({
    pitch: headRotation.pitch + tuningProfile.headRotationOffset.pitch,
    roll: headRotation.roll + tuningProfile.headRotationOffset.roll,
    yaw: headRotation.yaw + tuningProfile.headRotationOffset.yaw,
  }, headRotation.yaw);
}

function applyExpressionPose(expressionIndex: number, headRotation: HeadRotation) {
  setAvatarPose(expressionIndex, headRotation);
  syncExpressionSelect(expressionIndex);
  return expressionIndex;
}

function syncExpressionSelect(expressionIndex: number) {
  if (expressionSelect) expressionSelect.value = String(expressionIndex);
}

function readCurrentBackground(): AvatarBackground {
  return {
    color: backgroundColorInput?.value ?? "#e8f0f7",
    transparent: isolateMode || (transparentBackgroundInput?.checked ?? false),
  };
}

function populateExpressionSelect() {
  if (!expressionSelect) return;

  expressionSelect.textContent = "";
  for (const expression of Object.values(FFLExpression).filter(
    (value): value is FFLExpression => typeof value === "number",
  )) {
    const option = document.createElement("option");
    option.value = String(expression);
    option.textContent = expressionLabel(expression);
    expressionSelect.append(option);
  }

  expressionSelect.value = String(FFLExpression.Normal);
}

let cameraRefreshSequence = 0;

async function refreshCameraList(options: { primePermission?: boolean } = {}) {
  if (!cameraSelect) return;

  const refreshSequence = ++cameraRefreshSequence;
  const selectedDeviceId = cameraSelect.value;

  try {
    const cameras = await faceTracker.listCameras(options);
    if (refreshSequence !== cameraRefreshSequence) return;

    cameraSelect.textContent = "";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Default camera";
    cameraSelect.append(defaultOption);

    for (const camera of cameras) {
      const option = document.createElement("option");
      option.value = camera.deviceId;
      option.textContent = camera.label;
      cameraSelect.append(option);
    }

    if (cameras.some((camera) => camera.deviceId === selectedDeviceId)) {
      cameraSelect.value = selectedDeviceId;
    }
    cameraSelect.disabled = false;
    logRenderEvent("camera list refreshed", { count: cameras.length });
  } catch (error) {
    if (refreshSequence !== cameraRefreshSequence) return;
    cameraSelect.disabled = cameraSelect.options.length <= 1;
    reportAppError(mediaErrorCode("camera", error), error, { action: "list devices" });
  }
}

async function refreshMicrophoneList() {
  if (!microphoneSelect) return;

  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const microphones = devices.filter(({ kind }) => kind === "audioinput");
    microphoneSelect.textContent = "";

    const defaultOption = document.createElement("option");
    defaultOption.value = "";
    defaultOption.textContent = "Default microphone";
    microphoneSelect.append(defaultOption);

    let microphoneNumber = 1;
    for (const microphone of microphones) {
      const option = document.createElement("option");
      option.value = microphone.deviceId;
      option.textContent = microphone.label || `Microphone ${microphoneNumber++}`;
      microphoneSelect.append(option);
    }

    microphoneAvailable = microphones.length > 0;
    microphoneSelect.disabled = microphones.length === 0 || lipSyncContext !== null;
    setLipSyncButtons();
    if (microphones.length === 0) {
      setLipSyncStatus(
        "No microphone was found. Camera jaw tracking is still available.",
        "idle",
      );
    }
    logRenderEvent("microphone list refreshed", { count: microphones.length });
  } catch (error) {
    microphoneAvailable = false;
    setLipSyncButtons();
    microphoneSelect.disabled = true;
    reportAppError(mediaErrorCode("microphone", error), error, { action: "list devices" });
  }
}

expressionSelect?.addEventListener("change", () => {
  const expressionIndex = Number(expressionSelect.value);
  applyExpressionPose(expressionIndex, currentAvatarPose.headRotation);
  logRenderEvent("manual expression selected", { expressionIndex });
});

blinkModeSelect.addEventListener("change", () => {
  const mode = blinkModeSelect.value;
  if (!isBlinkMode(mode)) return;
  writeStringPreference(BLINK_MODE_STORAGE_KEY, mode);
  applyBlinkMode(mode);
  logRenderEvent("blink mode changed", { mode });
});

for (const input of [blinkRateInput, blinkDurationInput]) {
  input?.addEventListener("input", () => {
    const options = readAutoBlinkInputs();
    writeJsonPreference(AUTO_BLINK_OPTIONS_STORAGE_KEY, options);
    applyAutoBlinkOptions(options);
  });
}

for (const input of trackingSources) {
  input.addEventListener("change", () => {
    const source = getTrackingSource();
    writeStringPreference(TRACKING_SOURCE_STORAGE_KEY, source);
    showTrackingSourceFields(source);
    applyBlinkMode(blinkMode);
    if (avatarLoaded && avatarHasExpressionVariants) setTrackingStatus("Ready to start tracking.", "success");
    if (source === "camera") void refreshCameraList({ primePermission: true });
    logRenderEvent("tracking source changed", { source });
  });
}

mirrorTrackingInput?.addEventListener("change", () => {
  const enabled = mirrorTrackingInput.checked;
  writeBooleanPreference(MIRROR_TRACKING_STORAGE_KEY, enabled);
  expressionPipeline.setMirrorTracking(enabled);
  logRenderEvent("mirror tracking toggled", { enabled });
});

const hatStatus = document.querySelector<HTMLElement>("#hat-status")!;

const shineFiles = document.querySelector<HTMLInputElement>("#shine-files")!;
const shineLoad = document.querySelector<HTMLButtonElement>("#shine-load")!;
const shineReset = document.querySelector<HTMLButtonElement>("#shine-reset")!;
const shineStatus = document.querySelector<HTMLElement>("#shine-status")!;

function showMaskCount() {
  const count = Object.keys(readMasks()).length;
  const defaults = bundledMaskCount() ? "14 eye shine styles included" : "Using built-in shapes";
  shineStatus.textContent = count ? `${count} of 14 custom styles` : defaults;
  shineReset.disabled = !count;
}

async function updateShineMasks(files: File[] | null) {
  const previous = readMasks();
  shineLoad.disabled = shineReset.disabled = true;
  let message = "Choose valid 64×64 eyeShine PNGs numbered 1 to 14.";
  try {
    const next = files ? { ...previous, ...await decodeMasks(files) } : {};
    message = "Could not save eye shine masks locally.";
    saveMasks(next);
    try {
      await avatarScene.refreshLocalAssets();
    } catch {
      message = "Could not refresh eye shine.";
      saveMasks(previous);
      throw new Error(message);
    }
    showMaskCount();
  } catch {
    showMaskCount();
    shineStatus.textContent = message;
  } finally {
    shineLoad.disabled = false;
  }
}

showMaskCount();
shineLoad.addEventListener("click", () => shineFiles.click());
shineFiles.addEventListener("change", () => {
  const files = Array.from(shineFiles.files ?? []);
  shineFiles.value = "";
  if (files.length) void updateShineMasks(files);
});
shineReset.addEventListener("click", () => void updateShineMasks(null));

shadingStyleSelect?.addEventListener("change", () => {
  const style = shadingStyleSelect.value;
  if (isShadingStyle(style)) void applyShadingStyle(style);
});

upperBodyIntensityInput?.addEventListener("input", () => {
  const intensity = normalizeBodyIntensity(upperBodyIntensityInput.valueAsNumber * 100);
  applyBodyIntensity(intensity);
  writeJsonPreference(UPPER_BODY_INTENSITY_STORAGE_KEY, intensity);
});

upperBodyFollowInput?.addEventListener("change", () => {
  const enabled = upperBodyFollowInput.checked;
  syncBodyIntensityEnabled();
  avatarScene.setUpperBodyFollow(enabled);
  writeBooleanPreference(UPPER_BODY_FOLLOW_STORAGE_KEY, enabled);
});

function savedBodyStyle(): BodyStyle {
  const style = readStringPreference(BODY_MODEL_STORAGE_KEY);
  return style && Array.from(bodyModelSelect?.options ?? []).some(o => o.value === style)
    ? style as BodyStyle : "stock";
}

bodyModelSelect?.addEventListener("change", async () => {
  const style = bodyModelSelect.value as BodyStyle;
  bodyModelSelect.disabled = true;
  try {
    await avatarScene.setBodyStyle(style);
    writeStringPreference(BODY_MODEL_STORAGE_KEY, style);
  } catch (error) {
    console.error("[MiiTuber] body change failed", error);
    const previous = savedBodyStyle();
    bodyModelSelect.value = previous;
    void avatarScene.setBodyStyle(previous);
    setStatus("Could not switch body model.", "error");
  } finally {
    bodyModelSelect.disabled = false;
  }
});

idleSway.addEventListener("change", () => {
  avatarScene.setIdleSway(idleStrength(Number(idleSway.value)));
  writeJsonPreference(IDLE_SWAY_STORAGE_KEY, idleStrength(Number(idleSway.value)));
});
playGesture.addEventListener("click", () => {
  if (!avatarScene.playGesture(gesture.value)) setStatus("Gesture unavailable for this avatar.", "error");
});

bodyStyleSelect?.addEventListener("change", () => {
  const style = parseBodyStyle(bodyStyleSelect.value);
  try {
    avatarScene.setOutfit(style);
    writeStringPreference(BODY_STYLE_STORAGE_KEY, style);
  } catch {
    bodyStyleSelect.value = parseBodyStyle(readStringPreference(BODY_STYLE_STORAGE_KEY));
    setStatus("Could not switch body style.", "error");
  }
});

bodyVisibleInput?.addEventListener("change", () => saveBodyVisibility(bodyVisibleInput.checked));

document.querySelector("#full-body")?.addEventListener("click", () => {
  saveBodyVisibility(true);
  avatarScene.resetCameraView();
  document.querySelector<HTMLButtonElement>('[data-close="avatar"]')?.click();
});

function saveBodyVisibility(visible: boolean) {
  if (bodyVisibleInput) bodyVisibleInput.checked = visible;
  avatarScene.setBodyVisible(visible);
  syncMotionControls();
  writeBooleanPreference(BODY_VISIBLE_STORAGE_KEY, visible);
  logRenderEvent("body visibility toggled", { visible });
}

transparentBackgroundInput?.addEventListener("change", () => {
  updateAvatarBackground();
  logRenderEvent("transparent background toggled", {
    enabled: transparentBackgroundInput.checked,
  });
});

backgroundColorInput?.addEventListener("input", () => {
  updateAvatarBackground();
  logRenderEvent("background color changed", {
    color: backgroundColorInput.value,
  });
});

isolateCaptureButton?.addEventListener("click", () => {
  setIsolateMode(true);
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && isolateMode) {
    setIsolateMode(false);
  }
});

startLipSyncButton?.addEventListener("click", () => {
  void requestStartLipSync();
});

async function requestStartLipSync() {
  try {
    await startLipSync();
  } catch (error) {
    stopLipSync();
    setLipSyncStatus(userFacingError(mediaErrorCode("microphone", error), error, {
      action: "start lip sync",
    }), "error");
    speakError(miiMicrophoneErrorLine(error));
  }
}

stopLipSyncButton?.addEventListener("click", () => {
  stopLipSync("Mic lip-sync stopped. Camera jaw tracking is still available.");
});

calibrateLipSyncButton?.addEventListener("click", () => {
  if (!lipSyncContext) {
    setLipSyncStatus("Start mic lip-sync first, then stay quiet for calibration.", "error");
    return;
  }

  lipSyncCalibrationSession = { startedAt: performance.now(), rmsSamples: [] };
  setLipSyncStatus("Calibrating silence... stay quiet for 1 second.");
});

calibrateButton?.addEventListener("click", () => {
  if (!tracking) {
    setCalibrationStatus("Start tracking first, then hold a neutral face.", "error");
    return;
  }

  calibrationSession = { startedAt: performance.now(), samples: [] };
  setCalibrationStatus("Calibrating neutral face... hold still for 2 seconds.");
});

resetProfileButton?.addEventListener("click", () => {
  const confirmed = window.confirm(
    "Restore all expression tuning and calibration values to their defaults?",
  );
  if (!confirmed) return;

  applyTuningProfile(createDefaultTuningProfile());
  setCalibrationStatus("Restored the default tuning profile.", "success");
});

async function initializeTuningProfilePersistence() {
  try {
    await tuningProfileStore.open();
  } catch (error) {
    setCalibrationStatus(userFacingError("TUNING_SAVE_FAILED", error, {
      action: "open automatic storage",
    }), "error");
    return;
  }
  if (tuningStorageNoteEl) {
    if (tuningProfileStore.isTauri) {
      tuningStorageNoteEl.textContent = "Changes are saved automatically inside MiiTuber.";
      tuningStorageNoteEl.title = "MiiTuber keeps a private working copy in its app data.";
    } else {
      tuningStorageNoteEl.textContent = "Changes are saved automatically in this browser.";
    }
  }

  try {
    const savedProfile = await tuningProfileStore.readWorkingCopy();
    if (savedProfile) {
      applyTuningProfile(parseTuningProfileJson(savedProfile), { persist: false });
    }
  } catch (error) {
    setCalibrationStatus(userFacingError("TUNING_IMPORT_INVALID", error, {
      action: tuningProfileStore.isTauri
        ? "load automatic working copy"
        : "load browser working copy",
    }), "error");
  }
}

function scheduleTuningProfileSave() {
  tuningProfileStore.scheduleSave(
    () => serializeTuningProfile(tuningProfile),
    (error) => {
      setCalibrationStatus(userFacingError("TUNING_SAVE_FAILED", error, {
        action: "automatic save",
      }), "error");
    },
  );
}

saveProfileButton?.addEventListener("click", async () => {
  try {
    if (await tuningProfileStore.saveCopy(serializeTuningProfile(tuningProfile))) {
      setCalibrationStatus("Saved a copy of your tuning profile.", "success");
    }
  } catch (error) {
    setCalibrationStatus(userFacingError("TUNING_SAVE_FAILED", error, {
      action: "save copy",
    }), "error");
  }
});

loadProfileButton?.addEventListener("click", async () => {
  try {
    const profileJson = await tuningProfileStore.importCopy();
    if (profileJson === null) return;

    applyTuningProfile(parseTuningProfileJson(profileJson));
    setCalibrationStatus("Imported your tuning profile.", "success");
  } catch (error) {
    setCalibrationStatus(userFacingError("TUNING_IMPORT_INVALID", error, {
      action: "import",
    }), "error");
  }
});

function populateTuningControls() {
  if (signalTuningControlsEl) {
    signalTuningControlsEl.textContent = "";
    for (const signalName of SIGNAL_NAMES) {
      signalTuningControlsEl.append(createSignalTuningRow(signalName));
    }
  }
  if (micMouthTuningControlEl) {
    micMouthTuningControlEl.replaceChildren(createMicMouthTuningRow());
  }

  oneEuroSmoothingInput?.addEventListener("input", () => {
    tuningProfile.oneEuro = oneEuroParamsFromSmoothing(
      clampNumber(oneEuroSmoothingInput.valueAsNumber, 0, 100),
    );
    applyTuningProfile(tuningProfile);
  });

  for (const { axis, input } of headRotationOffsetControls) {
    input?.addEventListener("input", () => {
      tuningProfile.headRotationOffset[axis] = clampNumber(input.valueAsNumber, -45, 45);
      applyTuningProfile(tuningProfile);
    });
  }

  showDebugInfoInput?.addEventListener("change", () => {
    setDebugInfoVisible(showDebugInfoInput.checked);
    writeBooleanPreference(SHOW_DEBUG_INFO_STORAGE_KEY, showDebugInfoInput.checked);
  });
  minimumHoldMsInput?.addEventListener("change", () => {
    tuningProfile.minimumHoldMs = nonNegativeInputValue(
      minimumHoldMsInput,
      tuningProfile.minimumHoldMs,
    );
    applyTuningProfile(tuningProfile);
  });
  renderTuningControls();
}

function createMicMouthTuningRow() {
  const row = document.createElement("div");
  row.className = "signal-tuning-row";

  const label = document.createElement("strong");
  label.textContent = "Mouth activation (microphone)";

  const state = document.createElement("span");
  state.className = "signal-state";
  state.dataset.micMouthState = "true";
  state.textContent = "off";

  const header = document.createElement("div");
  header.className = "signal-tuning-row__header";
  header.append(label, state);

  const rail = document.createElement("div");
  rail.className = "threshold-rail";
  rail.dataset.micMouthRail = "true";
  rail.innerHTML = '<span class="threshold-band"></span><span class="threshold-marker threshold-marker--exit"></span><span class="threshold-marker threshold-marker--enter"></span><span class="threshold-score"></span>';

  row.append(
    header,
    rail,
    createMicMouthRangeInput("enter", "Enter"),
    createMicMouthRangeInput("exit", "Exit"),
    createMicMouthRangeInput("gain", "Gain"),
  );
  return row;
}

function createMicMouthRangeInput(
  field: "enter" | "exit" | "gain",
  labelText: string,
) {
  const label = document.createElement("label");
  const labelTextEl = document.createElement("span");
  labelTextEl.className = "signal-control-label";
  labelTextEl.textContent = labelText;

  const input = document.createElement("input");
  input.type = "range";
  input.step = "0.01";
  input.min = "0";
  input.max = field === "gain" ? "3" : "1";
  input.dataset.micMouthField = field;
  input.addEventListener("change", () => {
    tuningProfile.lipSync.activation[field] = clampNumber(
      input.valueAsNumber,
      0,
      field === "gain" ? 3 : 1,
    );
    if (tuningProfile.lipSync.activation.exit > tuningProfile.lipSync.activation.enter) {
      tuningProfile.lipSync.activation.exit = tuningProfile.lipSync.activation.enter;
    }
    applyTuningProfile(tuningProfile);
  });

  const value = document.createElement("span");
  value.className = "signal-control-value";
  value.dataset.micMouthValue = field;
  label.append(labelTextEl, input, value);
  return label;
}

function createSignalTuningRow(signalName: SignalName) {
  const row = document.createElement("div");
  row.className = "signal-tuning-row";
  row.dataset.signalRow = signalName;

  const label = document.createElement("strong");
  label.textContent = signalTuningLabel(signalName);

  const state = document.createElement("span");
  state.className = "signal-state";
  state.dataset.signalState = signalName;
  state.textContent = "off";

  const header = document.createElement("div");
  header.className = "signal-tuning-row__header";
  header.append(label, state);

  const rail = document.createElement("div");
  rail.className = "threshold-rail";
  rail.dataset.thresholdRail = signalName;
  rail.innerHTML = '<span class="threshold-band"></span><span class="threshold-marker threshold-marker--exit"></span><span class="threshold-marker threshold-marker--enter"></span><span class="threshold-score"></span>';

  row.append(
    header,
    rail,
    createSignalRangeInput(signalName, "enter", "Enter"),
    createSignalRangeInput(signalName, "exit", "Exit"),
    createSignalRangeInput(signalName, "gain", "Gain"),
  );

  return row;
}

function signalTuningLabel(signalName: SignalName) {
  const labels: Record<SignalName, string> = {
    mouthOpen: "Mouth open (camera)",
    smile: "Smile",
    blinkLeft: "Left eye blink",
    blinkRight: "Right eye blink",
    anger: "Anger",
    sorrow: "Sadness",
    surprise: "Surprise",
  };
  return labels[signalName];
}

function createSignalRangeInput(
  signalName: SignalName,
  field: "enter" | "exit" | "gain",
  labelText: string,
) {
  const label = document.createElement("label");

  const labelTextEl = document.createElement("span");
  labelTextEl.className = "signal-control-label";
  labelTextEl.textContent = labelText;

  const input = document.createElement("input");
  input.type = "range";
  input.step = "0.01";
  input.min = "0";
  input.max = field === "gain" ? "3" : "1";
  input.dataset.signal = signalName;
  input.dataset.field = field;
  input.addEventListener("change", () => {
    if (field === "gain") {
      tuningProfile.gains[signalName] = clampNumber(input.valueAsNumber, 0, 3);
    } else {
      tuningProfile.thresholds[signalName][field] = clampNumber(
        input.valueAsNumber,
        0,
        1,
      );
      if (
        tuningProfile.thresholds[signalName].exit >
        tuningProfile.thresholds[signalName].enter
      ) {
        tuningProfile.thresholds[signalName].exit =
          tuningProfile.thresholds[signalName].enter;
      }
    }
    applyTuningProfile(tuningProfile);
  });

  label.append(input);
  const value = document.createElement("span");
  value.className = "signal-control-value";
  value.dataset.signalValue = `${signalName}:${field}`;
  label.append(labelTextEl, input, value);
  return label;
}

function applyTuningProfile(
  profile: TuningProfile,
  options: { persist?: boolean } = {},
) {
  tuningProfile = normalizeTuningProfile(profile);
  expressionPipeline.updateProfile(tuningProfile);
  lipSyncEnvelope.updateOptions(tuningProfile.lipSync);
  renderTuningControls();
  // Re-apply the current pose so a changed head rotation offset shows up
  // immediately, even when idle or when tracking has no face to report.
  setAvatarPose(baseExpressionIndex, currentAvatarPose.headRotation);
  if (options.persist !== false) scheduleTuningProfileSave();
}

function renderTuningControls() {
  const smoothing = smoothingFromOneEuroParams(tuningProfile.oneEuro);
  if (oneEuroSmoothingInput) {
    oneEuroSmoothingInput.value = String(smoothing);
  }
  if (oneEuroSmoothingValueEl) {
    oneEuroSmoothingValueEl.textContent = `${smoothing}%`;
  }
  if (minimumHoldMsInput) {
    minimumHoldMsInput.value = String(tuningProfile.minimumHoldMs);
  }

  for (const { axis, input, valueEl } of headRotationOffsetControls) {
    const offset = tuningProfile.headRotationOffset[axis];
    if (input) input.value = String(offset);
    if (valueEl) valueEl.textContent = formatHeadRotationValue(offset);
  }

  micMouthTuningControlEl
    ?.querySelectorAll<HTMLInputElement>("input[data-mic-mouth-field]")
    .forEach((input) => {
      const field = input.dataset.micMouthField as "enter" | "exit" | "gain";
      input.value = String(tuningProfile.lipSync.activation[field]);
    });

  signalTuningControlsEl
    ?.querySelectorAll<HTMLInputElement>("input[data-signal][data-field]")
    .forEach((input) => {
      const signalName = input.dataset.signal as SignalName;
      const field = input.dataset.field;
      if (field === "gain") {
        input.value = String(tuningProfile.gains[signalName]);
      } else if (field === "enter" || field === "exit") {
        input.value = String(tuningProfile.thresholds[signalName][field]);
      }
    });
  renderSignalDebugState(
    { ...latestExpressionScores, mouthOpen: latestCameraMouthScore },
    { ...latestExpressionSignals, mouthOpen: latestCameraMouthSignal },
  );
  renderMicMouthTuningState(
    latestMicrophoneMouthScore,
    latestMicrophoneMouthSignal,
  );
}

function easeHeadTowardNeutral(now: number) {
  if (faceLostAt === null) {
    faceLostAt = now;
    faceLostLastFrameAt = now;
    return;
  }
  if (now - faceLostAt < FACE_LOST_HOLD_MS) {
    faceLostLastFrameAt = now;
    return;
  }

  const { headRotation } = currentAvatarPose;
  const { pitch, yaw, roll } = headRotation;
  if (Math.max(Math.abs(pitch), Math.abs(yaw), Math.abs(roll)) < 0.1) return;

  const dt = now - faceLostLastFrameAt;
  faceLostLastFrameAt = now;
  const keep = Math.exp(-dt / FACE_LOST_EASE_TAU_MS);
  applyExpressionPose(baseExpressionIndex, {
    pitch: pitch * keep,
    yaw: yaw * keep,
    roll: roll * keep,
  });
}

function handleTrackingFrame({ results, trackingFps, detectMs }: FaceTrackerFrame) {
  const blendshapes = results.faceBlendshapes?.[0]?.categories ?? [];
  const matrixData = results.facialTransformationMatrixes?.[0]?.data;
  const transformMatrix = matrixData ? new Float32Array(matrixData) : undefined;

  if (blendshapes.length === 0) {
    avatarPoseCoordinator.markFaceMissing();
    easeHeadTowardNeutral(performance.now());
    renderBlendshapeBars([]);
    setTrackingStatus("Tracking, but no face is currently detected.", "idle");
    return;
  }

  faceLostAt = null;
  const now = performance.now();
  updateCalibrationSession(blendshapes, now);
  const pipelineFrame = avatarPoseCoordinator.updateCamera(
    { blendshapes, transformMatrix, trackingFps, detectMs },
    now,
    getExternalMouthOpenScore(),
    getMouthOpenSource(),
  );
  const expressionIndex = applyCoordinatedAvatarPose(pipelineFrame, "camera");

  setTrackingStatus(
    `Tracking face at ${Math.round(trackingFps)} fps. Expression ${expressionLabel(expressionIndex)}.`,
    "success",
  );
}

/**
 * Applies the latest camera and microphone inputs through one expression
 * pipeline. Camera frames refresh the full face pose; microphone frames can
 * independently refresh the mouth, including when the camera is stopped or
 * temporarily cannot see a face.
 */
function applyCoordinatedAvatarPose(
  pipelineFrame: ReturnType<AvatarPoseCoordinator["updateMicrophone"]>,
  updateSource: "camera" | "microphone",
) {
  latestExpressionScores = pipelineFrame.rawMapped.scores;
  latestExpressionSignals = pipelineFrame.signals;
  latestCameraMouthScore = pipelineFrame.cameraMouthOpenScore;
  latestCameraMouthSignal = pipelineFrame.cameraMouthOpenSignal;
  latestMicrophoneMouthScore = pipelineFrame.microphoneMouthOpenScore;
  latestMicrophoneMouthSignal = pipelineFrame.microphoneMouthOpenSignal;

  // With no current face, retain the existing head pose. The camera's
  // no-face path owns the hold/ease behavior; microphone updates only change
  // the expression and must not snap the head back to an old camera matrix.
  const headRotation =
    updateSource === "microphone" && !avatarPoseCoordinator.isFaceDetected()
      ? currentAvatarPose.headRotation
      : pipelineFrame.headRotation;
  const expressionIndex = applyExpressionPose(
    pipelineFrame.expressionIndex,
    headRotation,
  );

  const cameraDebug = avatarPoseCoordinator.getCameraDebugState();
  setDebugValues(
    expressionIndex,
    formatChannels(pipelineFrame.mapped.channels),
    pipelineFrame.remainingHoldMs,
    headRotation,
    cameraDebug.trackingFps,
    cameraDebug.detectMs,
    formatExpressionScores(pipelineFrame.mapped.scores),
    formatTopBlendshapes(cameraDebug.blendshapes),
  );
  renderSignalDebugState(
    { ...pipelineFrame.rawMapped.scores, mouthOpen: pipelineFrame.cameraMouthOpenScore },
    { ...pipelineFrame.signals, mouthOpen: pipelineFrame.cameraMouthOpenSignal },
  );
  renderMicMouthTuningState(
    pipelineFrame.microphoneMouthOpenScore,
    pipelineFrame.microphoneMouthOpenSignal,
  );
  if (updateSource === "camera") {
    renderBlendshapeBars(
      cameraDebug.blendshapes,
      pipelineFrame.smoothedBlendshapes,
    );
  }
  return expressionIndex;
}

async function startLipSync() {
  if (lipSyncContext) return;

  setLipSyncStatus("Starting microphone...");
  const selectedMicrophoneId = microphoneSelect?.value || undefined;
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: selectedMicrophoneId ? { exact: selectedMicrophoneId } : undefined,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  });
  const context = new AudioContext();
  const source = context.createMediaStreamSource(stream);
  const analyser = context.createAnalyser();
  analyser.fftSize = 1024;
  source.connect(analyser);

  const samples = new Float32Array(analyser.fftSize);
  lipSyncContext = context;
  lipSyncStream = stream;
  lipSyncEnvelope.updateOptions(tuningProfile.lipSync);
  lipSyncEnvelope.reset();

  const update = () => {
    analyser.getFloatTimeDomainData(samples);
    lipSyncRawRms = rootMeanSquare(samples);
    updateLipSyncCalibrationSession(lipSyncRawRms, performance.now());
    lipSyncMouthScore = lipSyncEnvelope.update(samples);
    setLipSyncDebugValue(lipSyncMouthScore);
    if (getMouthOpenSource() !== "camera") {
      const pipelineFrame = avatarPoseCoordinator.updateMicrophone(
        performance.now(),
        getExternalMouthOpenScore(),
        getMouthOpenSource(),
      );
      applyCoordinatedAvatarPose(pipelineFrame, "microphone");
    }
    lipSyncAnimationId = requestAnimationFrame(update);
  };
  update();

  setLipSyncButtons(true);
  void refreshMicrophoneList();
  setLipSyncStatus("Mic lip-sync running. Mouth source controls how it blends.", "success");
}

function stopLipSync(message?: string) {
  avatarPoseCoordinator.speech.reset();
  const microphoneWasDrivingMouth = getMouthOpenSource() !== "camera";
  if (lipSyncAnimationId !== null) {
    cancelAnimationFrame(lipSyncAnimationId);
    lipSyncAnimationId = null;
  }

  lipSyncStream?.getTracks().forEach((track) => track.stop());
  lipSyncStream = null;
  void lipSyncContext?.close();
  lipSyncContext = null;
  lipSyncMouthScore = 0;
  lipSyncRawRms = 0;
  lipSyncCalibrationSession = null;
  lipSyncEnvelope.reset();
  setLipSyncButtons(false);
  setLipSyncDebugValue(0);
  if (microphoneWasDrivingMouth) {
    const pipelineFrame = avatarPoseCoordinator.updateMicrophone(
      performance.now(),
      0,
      getMouthOpenSource(),
    );
    applyCoordinatedAvatarPose(pipelineFrame, "microphone");
  }
  void refreshMicrophoneList();

  if (message) setLipSyncStatus(message);
}

function updateLipSyncCalibrationSession(rms: number, now: number) {
  if (!lipSyncCalibrationSession) return;

  lipSyncCalibrationSession.rmsSamples.push(rms);
  const elapsedMs = now - lipSyncCalibrationSession.startedAt;
  setLipSyncStatus(
    `Calibrating silence... ${Math.max(0, 1 - elapsedMs / 1000).toFixed(1)}s left.`,
  );

  if (elapsedMs < 1000) return;

  const averageRms =
    lipSyncCalibrationSession.rmsSamples.reduce((sum, sample) => sum + sample, 0) /
    Math.max(1, lipSyncCalibrationSession.rmsSamples.length);
  const noiseFloor = clampNumber(averageRms + 0.005, 0, 0.5);
  tuningProfile.lipSync.noiseFloor = noiseFloor;
  tuningProfile.lipSync.speakingLevel = Math.max(
    tuningProfile.lipSync.speakingLevel,
    noiseFloor + 0.08,
  );
  lipSyncCalibrationSession = null;
  applyTuningProfile(tuningProfile);
  setLipSyncStatus(
    `Calibrated silence floor at ${noiseFloor.toFixed(3)} RMS. Current mic RMS is ${lipSyncRawRms.toFixed(3)}.`,
    "success",
  );
}

function getExternalMouthOpenScore() {
  return getMouthOpenSource() === "camera" ? 0 : lipSyncMouthScore;
}

function getMouthOpenSource(): MouthOpenSource {
  return resolveMouthOpenSource(mouthSourceSelect?.value, lipSyncContext !== null);
}

function updateCalibrationSession(blendshapes: BlendshapeCategory[], now: number) {
  if (!calibrationSession) return;

  calibrationSession.samples.push(blendshapes);
  const elapsedMs = now - calibrationSession.startedAt;
  setCalibrationStatus(
    `Calibrating neutral face... ${Math.max(0, 2 - elapsedMs / 1000).toFixed(1)}s left.`,
  );

  if (elapsedMs < 2000) return;

  tuningProfile.calibration = averageBlendshapeSamples(calibrationSession.samples);
  calibrationSession = null;
  applyTuningProfile(tuningProfile);
  setCalibrationStatus(
    `Captured neutral baseline for ${Object.keys(tuningProfile.calibration).length} blendshapes.`,
    "success",
  );
}

startTrackingButton?.addEventListener("click", () => {
  void startTracking();
});

async function startTracking() {
  if (!avatarLoaded) {
    setTrackingStatus("Render an avatar before starting webcam tracking.", "error");
    return;
  }

  if (!avatarHasExpressionVariants) {
    setTrackingStatus(
      "Render an avatar with expression variants before starting webcam tracking.",
      "error",
    );
    return;
  }

  if (getTrackingSource() === "mouse") {
    startMouseTracking();
    return;
  }

  try {
    tracking = true;
    setTrackingButtons();
    setTrackingStatus("Starting webcam tracking...");
    await faceTracker.start(
      {
        onFrame: handleTrackingFrame,
        onError: handleTrackingRuntimeError,
      },
      {
        deviceId: cameraSelect?.value || undefined,
        maxFps: getTrackingFps(),
      },
    );
    await refreshCameraList();
    setTrackingStatus("Webcam tracking started. Make a face.", "success");
  } catch (error) {
    tracking = false;
    setTrackingButtons();
    setTrackingStatus(userFacingError(mediaErrorCode("camera", error), error, {
      action: "start tracking",
    }), "error");
    speakError(miiCameraErrorLine(error));
  }
}

function startMouseTracking() {
  if (!isRunningInTauri()) {
    setTrackingStatus("Mouse tracking only works in the MiiTuber app.", "error");
    return;
  }

  tracking = true;
  setTrackingButtons();
  mouseTracker.start(
    {
      getHeadClientPosition: () => avatarScene.headClientPosition(),
      onRotation: (rotation) => {
        setAvatarPose(baseExpressionIndex, rotation);
      },
      onUnsupported: () => {
        tracking = false;
        resetAvatarTrackingState();
        setTrackingButtons();
        setTrackingStatus(
          "Couldn't read your cursor. On Linux, mouse tracking needs an X11 session (Wayland hides the cursor).",
          "error",
        );
      },
      onError: (error) => {
        console.error("[MiiTuber] mouse tracking failed", error);
        tracking = false;
        resetAvatarTrackingState();
        setTrackingButtons();
        setTrackingStatus("Mouse tracking stopped unexpectedly.", "error");
      },
    },
    currentAvatarPose.headRotation,
  );
  setTrackingStatus("Following your mouse.", "success");
}

function handleTrackingRuntimeError(error: unknown) {
  tracking = false;
  resetAvatarTrackingState();
  setTrackingButtons();
  setTrackingStatus(userFacingError(mediaErrorCode("camera", error), error, {
    action: "tracking runtime",
  }), "error");
}

stopTrackingButton?.addEventListener("click", () => {
  stopTracking(
    getTrackingSource() === "mouse"
      ? "Mouse tracking stopped."
      : "Tracking stopped. Camera released.",
  );
});

function stopTracking(message?: string) {
  faceTracker.stop();
  mouseTracker.stop();
  tracking = false;
  resetAvatarTrackingState();
  setTrackingButtons();

  if (message) {
    setTrackingStatus(message);
  }
}

function setIsolateMode(enabled: boolean) {
  isolateMode = enabled;
  document.documentElement.classList.toggle("capture-isolate", enabled);
  document.body.classList.toggle("capture-isolate", enabled);

  if (isolateHintEl) {
    // Re-trigger the fade animation each time isolate mode is entered so the
    // "Press Esc to go back" prompt reappears; it fades fully out on its own.
    isolateHintEl.classList.remove("is-visible");
    if (enabled) {
      void isolateHintEl.offsetWidth; // force reflow to restart the animation
      isolateHintEl.classList.add("is-visible");
    }
  }

  // Keep the user's orbit/zoom — entering or leaving isolate mode should only
  // change the background, never re-frame the camera.
  updateAvatarBackground();
  requestAnimationFrame(() => {
    avatarScene.resize();
  });
  logRenderEvent("capture isolate toggled", { enabled });
}

function updateAvatarBackground() {
  const { color, transparent } = readCurrentBackground();
  avatarScene.setBackground({ color, transparent });
  previewFrameEl?.classList.toggle("transparent-preview", transparent);
  document.documentElement.style.setProperty("--avatar-background", color);
  document.documentElement.style.backgroundColor = "";
  document.body.style.backgroundColor = "";
  canvas.style.backgroundColor = "";
}

function resetAvatarTrackingState() {
  faceLostAt = null;
  avatarPoseCoordinator.reset();
  const expressionIndex = applyExpressionPose(FFLExpression.Normal, {
    pitch: 0,
    yaw: 0,
    roll: 0,
  });
  setDebugValues(
    expressionIndex,
    formatChannels({ eyes: "open", mouth: "closed", emotion: "normal" }),
    0,
    { pitch: 0, yaw: 0, roll: 0 },
    0,
  );
  latestExpressionScores = zeroExpressionScores();
  latestExpressionSignals = zeroExpressionSignals();
  latestCameraMouthScore = 0;
  latestCameraMouthSignal = false;
  latestMicrophoneMouthScore = 0;
  latestMicrophoneMouthSignal = false;
  renderSignalDebugState(latestExpressionScores, latestExpressionSignals);
  renderMicMouthTuningState(0, false);
  renderBlendshapeBars([]);
}

function renderSignalDebugState(
  scores: ExpressionScores,
  signals: ExpressionSignals,
) {
  for (const signalName of SIGNAL_NAMES) {
    const thresholds = tuningProfile.thresholds[signalName];
    const score = clamp01(scores[signalName]);

    const stateEl = document.querySelector<HTMLElement>(
      `[data-signal-state="${signalName}"]`,
    );
    if (stateEl) {
      stateEl.textContent = signals[signalName] ? "on" : "off";
      stateEl.dataset.active = String(signals[signalName]);
    }

    const rail = document.querySelector<HTMLElement>(
      `[data-threshold-rail="${signalName}"]`,
    );
    if (rail) {
      rail.style.setProperty("--exit", String(thresholds.exit * 100));
      rail.style.setProperty("--enter", String(thresholds.enter * 100));
      rail.style.setProperty("--score", String(score * 100));
    }

    document
      .querySelectorAll<HTMLElement>(`[data-signal-value^="${signalName}:"]`)
      .forEach((valueEl) => {
        const field = valueEl.dataset.signalValue?.split(":")[1];
        if (field === "gain") {
          valueEl.textContent = tuningProfile.gains[signalName].toFixed(2);
        } else if (field === "enter" || field === "exit") {
          valueEl.textContent = tuningProfile.thresholds[signalName][field].toFixed(2);
        }
      });
  }
}

function renderMicMouthTuningState(score: number, active: boolean) {
  const activation = tuningProfile.lipSync.activation;
  const stateEl = micMouthTuningControlEl?.querySelector<HTMLElement>(
    "[data-mic-mouth-state]",
  );
  if (stateEl) {
    stateEl.textContent = active ? "on" : "off";
    stateEl.dataset.active = String(active);
  }

  const rail = micMouthTuningControlEl?.querySelector<HTMLElement>(
    "[data-mic-mouth-rail]",
  );
  if (rail) {
    rail.style.setProperty("--exit", String(activation.exit * 100));
    rail.style.setProperty("--enter", String(activation.enter * 100));
    rail.style.setProperty("--score", String(clamp01(score) * 100));
  }

  micMouthTuningControlEl
    ?.querySelectorAll<HTMLElement>("[data-mic-mouth-value]")
    .forEach((valueEl) => {
      const field = valueEl.dataset.micMouthValue as "enter" | "exit" | "gain";
      valueEl.textContent = activation[field].toFixed(2);
    });
}

function nonNegativeInputValue(input: HTMLInputElement, fallback: number) {
  return input.valueAsNumber >= 0 ? input.valueAsNumber : fallback;
}






function getLibraryStorage() {
  return window.localStorage;
}

function getTourStorage() {
  return window.localStorage;
}





function applyBodyIntensity(intensity: number) {
  if (upperBodyIntensityInput) upperBodyIntensityInput.value = String(intensity / 100);
  if (upperBodyIntensityValue) upperBodyIntensityValue.value = `${(intensity / 100).toFixed(1)}\u00d7`;
  avatarScene.setUpperBodyIntensity(intensity);
}

function syncBodyIntensityEnabled() {
  if (upperBodyIntensityInput) upperBodyIntensityInput.disabled = !upperBodyFollowInput?.checked;
}

function initializeBodyVisibleToggle() {
  idleSway.value = String(idleStrength(readJsonPreference(IDLE_SWAY_STORAGE_KEY)));
  avatarScene.setIdleSway(idleStrength(Number(idleSway.value)));
  const style = parseBodyStyle(readStringPreference(BODY_STYLE_STORAGE_KEY));
  if (bodyStyleSelect) bodyStyleSelect.value = style;
  avatarScene.setOutfit(style);
  applyBodyIntensity(normalizeBodyIntensity(readJsonPreference(UPPER_BODY_INTENSITY_STORAGE_KEY)));
  const follow = readBooleanPreference(UPPER_BODY_FOLLOW_STORAGE_KEY, false);
  if (upperBodyFollowInput) upperBodyFollowInput.checked = follow;
  syncBodyIntensityEnabled();
  avatarScene.setUpperBodyFollow(follow);
  const visible = readBooleanPreference(BODY_VISIBLE_STORAGE_KEY, true);
  if (bodyVisibleInput) bodyVisibleInput.checked = visible;
  syncMotionControls();
  avatarScene.setBodyVisible(visible);
}



function initializeAutoBlink() {
  const storedMode = readStringPreference(BLINK_MODE_STORAGE_KEY);
  applyAutoBlinkOptions(
    normalizeAutoBlinkOptions(readJsonPreference(AUTO_BLINK_OPTIONS_STORAGE_KEY)),
  );
  applyBlinkMode(isBlinkMode(storedMode) ? storedMode : DEFAULT_BLINK_MODE);
  window.setInterval(tickAutoBlink, AUTO_BLINK_TICK_MS);
}

function applyBlinkMode(mode: BlinkMode) {
  blinkMode = mode;
  blinkModeSelect.value = mode;
  if (blinkModeHintEl) {
    blinkModeHintEl.textContent = getTrackingSource() === "mouse"
      ? "Mouse tracking uses automatic blinks."
      : BLINK_MODE_HINTS[mode];
  }
  const autoDisabled = !autoBlinkActive();
  if (blinkRateInput) blinkRateInput.disabled = autoDisabled;
  if (blinkDurationInput) blinkDurationInput.disabled = autoDisabled;
  expressionPipeline.setBlinkMode(mode);
  tickAutoBlink();
}

function readAutoBlinkInputs(): AutoBlinkOptions {
  return normalizeAutoBlinkOptions({
    blinksPerMinute: Number(blinkRateInput?.value),
    durationMs: Number(blinkDurationInput?.value),
  });
}

function applyAutoBlinkOptions(options: AutoBlinkOptions) {
  if (blinkRateInput) blinkRateInput.value = String(options.blinksPerMinute);
  if (blinkRateValueEl) blinkRateValueEl.textContent = String(options.blinksPerMinute);
  if (blinkDurationInput) blinkDurationInput.value = String(options.durationMs);
  if (blinkDurationValueEl) blinkDurationValueEl.textContent = `${options.durationMs} ms`;
  autoBlinker.setOptions(options);
}

function initializeTrackingSource() {
  const stored = readStringPreference(TRACKING_SOURCE_STORAGE_KEY);
  const source: TrackingSource = stored === "mouse" ? "mouse" : "camera";
  for (const input of trackingSources) input.checked = input.value === source;
  showTrackingSourceFields(source);
  applyBlinkMode(blinkMode);
}

function initializeMirrorTracking() {
  const enabled = readBooleanPreference(MIRROR_TRACKING_STORAGE_KEY, false);
  if (mirrorTrackingInput) mirrorTrackingInput.checked = enabled;
  expressionPipeline.setMirrorTracking(enabled);
}

let activeShadingStyle: ShadingStyle = DEFAULT_SHADING_STYLE;

function initializeShadingStyle() {
  const stored = readStringPreference(SHADING_STYLE_STORAGE_KEY);
  activeShadingStyle = isShadingStyle(stored) ? stored : DEFAULT_SHADING_STYLE;
  if (shadingStyleSelect) shadingStyleSelect.value = activeShadingStyle;
  // No model is loaded yet, so this only sets the style the first load uses.
  void avatarScene.setShadingStyle(activeShadingStyle);
}

async function applyShadingStyle(style: ShadingStyle) {
  const previous = activeShadingStyle;
  activeShadingStyle = style;
  writeStringPreference(SHADING_STYLE_STORAGE_KEY, style);
  try {
    await avatarScene.setShadingStyle(style);
    logRenderEvent("shading style changed", { style });
  } catch (error) {
    // The rebuild failed before the old model was disposed, so the previous
    // style is still on screen. Put the picker back to match it.
    console.error("[MiiTuber] shading style change failed", { style, error });
    if (activeShadingStyle !== style) return; // A newer change superseded this one.
    activeShadingStyle = previous;
    writeStringPreference(SHADING_STYLE_STORAGE_KEY, previous);
    if (shadingStyleSelect) shadingStyleSelect.value = previous;
    void avatarScene.setShadingStyle(previous);
    setStatus("Could not switch shading style.", "error");
  }
}

function autoBlinkActive() {
  return getTrackingSource() === "mouse" || usesAutoBlink(blinkMode);
}

function tickAutoBlink() {
  const active = autoBlinkActive();
  if (!active) autoBlinker.reset();
  const closed = active && autoBlinker.update(performance.now());
  if (closed === autoBlinkClosed) return;

  autoBlinkClosed = closed;
  setAvatarPose(baseExpressionIndex, currentAvatarPose.headRotation);
}

function initializeDebugInfoToggle() {
  setDebugInfoVisible(readBooleanPreference(SHOW_DEBUG_INFO_STORAGE_KEY, false));
}

function setDebugInfoVisible(visible: boolean) {
  if (showDebugInfoInput) showDebugInfoInput.checked = visible;
  if (advancedDebugInfoEl) advancedDebugInfoEl.hidden = !visible;
}

function wireTourControls() {
  tourReplayButton?.addEventListener("click", replayCurrentTour);
}

function replayCurrentTour() {
  const chapterId: TourChapterId = appShellEl?.classList.contains("mode-workspace")
    ? "workspace"
    : "library";
  startTour(chapterId);
}

function startTourIfNeeded(chapterId: TourChapterId) {
  if (
    updateExperience.isBlocking() ||
    activeTourChapterId === chapterId
  ) return;

  const state = readTourState(getTourStorage());
  if (shouldAutoStart(chapterId, state)) {
    startTour(chapterId);
  }
}

function startTour(chapterId: TourChapterId) {
  if (!rendererPrewarmFinished || !tourRootEl) return;

  endActiveTour();
  errorSpeaker?.dismiss();

  const controller = new TourController((completedChapterId) => {
    const state = readTourState(getTourStorage());
    writeTourState(getTourStorage(), {
      ...state,
      [completedChapterId]: true,
    });

    if (activeTourController === controller) {
      activeTourController = null;
      activeTourPresenter = null;
      activeTourChapterId = null;
    }
  });
  controller.start(TOUR_CHAPTERS[chapterId]);

  const presenter = new TourPresenter({
    root: tourRootEl,
    controller,
    sfxUrl: "/mii-sfx.m4a",
    portraitBaseUrl: "/tour/",
  });

  activeTourController = controller;
  activeTourPresenter = presenter;
  activeTourChapterId = chapterId;
  presenter.start();
}

function speakError(line: MiiErrorLine) {
  getErrorSpeaker()?.speak(line);
}

function getErrorSpeaker(): ErrorSpeaker | null {
  if (!tourRootEl) return null;

  errorSpeaker ??= new ErrorSpeaker({
    root: tourRootEl,
    sfxUrl: "/mii-sfx.m4a",
    portraitBaseUrl: "/tour/",
    isTourActive: () => activeTourPresenter !== null,
  });
  return errorSpeaker;
}

function endActiveTour() {
  const controller = activeTourController;
  const presenter = activeTourPresenter;

  activeTourController = null;
  activeTourPresenter = null;
  activeTourChapterId = null;

  controller?.skip();
  presenter?.destroy();
}

function setAppMode(mode: "library" | "workspace") {
  if (!appShellEl) return;
  appShellEl.classList.toggle("mode-library", mode === "library");
  appShellEl.classList.toggle("mode-workspace", mode === "workspace");

  if (mode === "workspace") {
    startTourIfNeeded("workspace");
  }
}

function renderLibraryGrid() {
  if (!avatarGridEl || !addAvatarTile) return;

  for (const tile of Array.from(
    avatarGridEl.querySelectorAll(".avatar-tile"),
  )) {
    tile.remove();
  }

  const avatars = readLibrary(getLibraryStorage());
  const fragment = document.createDocumentFragment();
  for (const avatar of avatars) {
    fragment.append(createAvatarTile(avatar));
  }
  avatarGridEl.insertBefore(fragment, addAvatarTile);
  void refreshLibraryThumbnails(avatars, ++libraryGeneration);
}

function createAvatarTile(avatar: LibraryAvatar) {
  const tile = document.createElement("div");
  tile.className = "avatar-tile";
  tile.dataset.avatarId = avatar.id;
  tile.setAttribute("role", "button");
  tile.tabIndex = 0;
  tile.addEventListener("click", () => {
    void selectAvatar(avatar.id);
  });
  tile.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      void selectAvatar(avatar.id);
    }
  });

  const thumb = document.createElement("div");
  thumb.className = "avatar-tile__thumb";
  if (avatar.thumbnailDataUrl) {
    const img = document.createElement("img");
    img.src = avatar.thumbnailDataUrl;
    img.alt = avatar.name;
    thumb.append(img);
  } else {
    const placeholder = document.createElement("span");
    placeholder.className = "avatar-tile__thumb-empty";
    placeholder.textContent = "No preview";
    thumb.append(placeholder);
  }

  const name = document.createElement("span");
  name.className = "avatar-tile__name";
  name.textContent = avatar.name;

  const menu = document.createElement("div");
  menu.className = "avatar-tile__menu";

  const renameBtn = document.createElement("button");
  renameBtn.type = "button";
  renameBtn.textContent = "Rename";
  renameBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    void requestRenameAvatar(avatar);
  });

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    void requestDeleteAvatar(avatar);
  });

  menu.append(renameBtn, deleteBtn);
  tile.append(thumb, name, menu);
  return tile;
}

async function requestRenameAvatar(avatar: LibraryAvatar) {
  const nextName = await openRenameAvatarModal(avatar.name);
  if (nextName === null) return;

  const sanitizedName = sanitizeName(nextName);
  renameAvatar(getLibraryStorage(), avatar.id, sanitizedName);
  renderLibraryGrid();
  if (currentAvatarId === avatar.id && workspaceAvatarNameEl) {
    workspaceAvatarNameEl.textContent = sanitizedName;
  }
}

async function requestDeleteAvatar(avatar: LibraryAvatar) {
  const confirmed = await openDeleteAvatarModal(avatar.name);
  if (!confirmed) return;

  removeAvatar(getLibraryStorage(), avatar.id);
  sessionPortraits.delete(avatar.id);
  if (currentAvatarId === avatar.id) {
    currentAvatarId = null;
    if (tracking) stopTracking();
    stopLipSync();
    setAppMode("library");
  }
  renderLibraryGrid();
}

function openRenameAvatarModal(currentName: string): Promise<string | null> {
  return openLibraryActionModal<string | null>({
    title: "Rename Avatar",
    buildBody: () => {
      const label = document.createElement("label");
      label.className = "field";
      label.textContent = "Name";

      const input = document.createElement("input");
      input.type = "text";
      input.value = currentName;
      input.autocomplete = "off";
      label.append(input);

      return { body: label, focusTarget: input, getValue: () => input.value };
    },
    confirmLabel: "Save",
    confirmClassName: "btn btn--primary",
  });
}

function openDeleteAvatarModal(name: string): Promise<boolean> {
  return openLibraryActionModal<boolean>({
    title: "Delete Avatar",
    buildBody: () => {
      const message = document.createElement("p");
      message.className = "library-action-message";
      message.textContent = `Delete "${name}"?`;
      return { body: message, getValue: () => true };
    },
    confirmLabel: "Delete",
    confirmClassName: "btn btn--danger",
  }).then(Boolean);
}

type LibraryActionModalOptions<T> = {
  title: string;
  buildBody: () => {
    body: HTMLElement;
    focusTarget?: HTMLElement;
    getValue: () => T;
  };
  confirmLabel: string;
  confirmClassName: string;
};

function openLibraryActionModal<T>(
  options: LibraryActionModalOptions<T>,
): Promise<T | null> {
  if (
    !libraryActionModal ||
    !libraryActionTitle ||
    !libraryActionClose ||
    !libraryActionBody ||
    !libraryActionFooter
  ) {
    return Promise.resolve(null);
  }

  libraryActionTitle.textContent = options.title;
  libraryActionBody.textContent = "";
  libraryActionFooter.textContent = "";

  const { body, focusTarget, getValue } = options.buildBody();
  const cancelButton = document.createElement("button");
  cancelButton.className = "btn";
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel";

  const confirmButton = document.createElement("button");
  confirmButton.className = options.confirmClassName;
  confirmButton.type = "button";
  confirmButton.textContent = options.confirmLabel;

  libraryActionBody.append(body);
  libraryActionFooter.append(confirmButton, cancelButton);
  libraryActionModal.hidden = false;

  return new Promise<T | null>((resolve) => {
    let settled = false;

    const settle = (value: T | null) => {
      if (settled) return;
      settled = true;
      libraryActionModal.hidden = true;
      libraryActionClose.removeEventListener("click", onCancel);
      cancelButton.removeEventListener("click", onCancel);
      confirmButton.removeEventListener("click", onConfirm);
      libraryActionModal.removeEventListener("click", onScrimClick);
      window.removeEventListener("keydown", onKeyDown);
      resolve(value);
    };

    const onCancel = () => settle(null);
    const onConfirm = () => settle(getValue());
    const onScrimClick = (event: MouseEvent) => {
      if (event.target === libraryActionModal) onCancel();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel();
      } else if (event.key === "Enter") {
        event.preventDefault();
        onConfirm();
      }
    };

    libraryActionClose.addEventListener("click", onCancel);
    cancelButton.addEventListener("click", onCancel);
    confirmButton.addEventListener("click", onConfirm);
    libraryActionModal.addEventListener("click", onScrimClick);
    window.addEventListener("keydown", onKeyDown);
    requestAnimationFrame(() => (focusTarget ?? confirmButton).focus());
  });
}

function wireLibraryControls() {
  addAvatarTile?.addEventListener("click", () => openImportModal());
  importClose?.addEventListener("click", () => closeImportModal());
  importCancel?.addEventListener("click", () => closeImportModal());
  importModal?.addEventListener("click", (event) => {
    if (event.target === importModal) closeImportModal();
  });
  importPick?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", () => void handleImportFile());
  importNameInput?.addEventListener("input", () => {
    if (importSaveButton) {
      importSaveButton.disabled = !pendingImport;
    }
  });
  importSaveButton?.addEventListener("click", () => saveImportedAvatar());
  backToLibraryButton?.addEventListener("click", () => {
    if (tracking) stopTracking();
    stopLipSync();
    currentAvatarId = null;
    setAppMode("library");
    renderLibraryGrid();
  });

  wireInspector(document.querySelector<HTMLElement>(".inspector")!, (name) => {
    if (name === "tracking" && getTrackingSource() === "camera") {
      void refreshCameraList({ primePermission: true });
    }
  });
  // Opening a workspace must never ask for camera access on its own.
  const requestCameraList = () => {
    if (!tracking && !cameraSelect?.options[1]?.value) {
      void refreshCameraList({ primePermission: true });
    }
  };
  cameraSelect?.addEventListener("pointerdown", requestCameraList);
  cameraSelect?.addEventListener("keydown", event => {
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) requestCameraList();
  });
}

function openImportModal() {
  pendingImport = null;
  if (importModal) importModal.hidden = false;
  if (importNameInput) {
    importNameInput.value = "";
    importNameInput.disabled = true;
  }
  if (importSaveButton) importSaveButton.disabled = true;
  if (importPreviewEl) {
    importPreviewEl.replaceChildren();
    const span = document.createElement("span");
    span.textContent = "No file selected";
    importPreviewEl.append(span);
  }
  setImportStatus("", "idle");
  if (fileInput) fileInput.value = "";
}

function closeImportModal() {
  if (importModal) importModal.hidden = true;
  pendingImport = null;
  if (fileInput) fileInput.value = "";
}

function setImportStatus(
  message: string,
  tone: "idle" | "error" | "success" = "idle",
) {
  if (!importStatusEl) return;
  importStatusEl.textContent = message;
  importStatusEl.dataset.tone = tone;
}

async function handleImportFile() {
  const file = fileInput?.files?.[0];
  if (!file) return;

  pendingImport = null;
  renderImportPreview(null);
  if (importSaveButton) importSaveButton.disabled = true;
  setImportStatus("Rendering a preview...");

  try {
    const buffer = await file.arrayBuffer();
    const fileBytes = new Uint8Array(buffer);
    const parsed = parseMiiImport(fileBytes, file.name);
    const bytes = Array.from(parsed.originalBytes);
    let thumbnailDataUrl: string | null = null;
    try {
      thumbnailDataUrl = await renderMiiThumbnail(parsed);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn("[MiiTuber] thumbnail render failed during import", {
        error,
        message,
      });
      // Same renderer the workspace uses — if it rejects the bytes here,
      // the avatar would never load. Fail the import instead of saving it.
      throw error;
    }

    if (fileInput?.files?.[0] !== file) return;
    // A portrait with a session model belongs only in the visible grid.
    const slot = modernHatSlot(parsed);
    pendingImport = { bytes, thumbnailDataUrl: localHat(slot) ? null : thumbnailDataUrl, slot };
    renderImportPreview(thumbnailDataUrl);
    const defaultName = file.name.replace(/\.[^.]+$/, "");
    if (importNameInput) {
      importNameInput.disabled = false;
      importNameInput.value = sanitizeName(defaultName);
    }
    if (importSaveButton) importSaveButton.disabled = false;
    const renderedOutfit = savedBodyStyle() === "miitomo" && hasClothes()
      && hasOutfit(parsed.accessories?.outfit, parsed.accessories?.outfitVariant);
    const missing = parsed.omitted.filter(detail => detail !== "outfit" || !renderedOutfit);
    if (slot > 9 && !localHat(slot) && !HAT_CATALOG[slot - 1]) missing.push("hat (local model unavailable)");
    if (missing.length) {
      const details = missing.join(", ");
      setImportStatus(`MiiTuber keeps the original file but cannot display these details (${details}).`);
    } else if (thumbnailDataUrl) {
      setImportStatus("Looks good. Name it and save.", "success");
    }
  } catch (error) {
    if (fileInput?.files?.[0] !== file) return;
    pendingImport = null;
    setImportStatus(error instanceof UnsupportedMiiFormatError
      ? error.message : userFacingError("AVATAR_FILE_INVALID", error), "error");
  }
}

function renderImportPreview(thumbnailDataUrl: string | null) {
  if (!importPreviewEl) return;
  importPreviewEl.replaceChildren();
  if (thumbnailDataUrl) {
    const img = document.createElement("img");
    img.src = thumbnailDataUrl;
    img.alt = "Avatar preview";
    importPreviewEl.append(img);
  } else {
    const span = document.createElement("span");
    span.textContent = "No thumbnail";
    importPreviewEl.append(span);
  }
}

function saveImportedAvatar() {
  if (!pendingImport) return;

  try {
    const name = sanitizeName(importNameInput?.value ?? "");
    addAvatar(getLibraryStorage(), {
      name,
      bytes: pendingImport.bytes,
      thumbnailDataUrl: pendingImport.thumbnailDataUrl,
      thumbnailStyle: thumbnailStyle(pendingImport.slot),
    });
    closeImportModal();
    renderLibraryGrid();
  } catch (error) {
    setImportStatus(userFacingError("AVATAR_SAVE_FAILED", error), "error");
  }
}

/**
 * Format a head rotation offset value (pitch, yaw, roll) for display.
 */
function formatHeadRotationValue(value: number): string {
  return value >= 0 ? `+${value}` : `${value}`;
}

async function selectAvatar(id: string) {
  const avatar = getAvatar(getLibraryStorage(), id);
  if (!avatar) return;

  if (tracking) stopTracking();
  avatarPoseCoordinator.speech.reset();
  currentAvatarId = id;
  if (workspaceAvatarNameEl) workspaceAvatarNameEl.textContent = avatar.name;
  setAppMode("workspace");
  requestAnimationFrame(() => avatarScene.resize());
  fields.disabled = true;
  editor.open = false;
  editStatus.textContent = "";
  editEmotion.value = String(FFLExpression.Surprise);
  looks = avatar.expressions ?? {};
  showLook();
  await renderAvatarBytes(avatar.bytes, avatar.name, id, looks);
  if (currentAvatarId === id) fields.disabled = !avatarLoaded;
}

let libraryGeneration = 0;
// Keep a single portrait per avatar, discarded with the selected models.
const sessionPortraits = new Map<string, { style: string; data: string }>();

function modernHatSlot(parsed: ReturnType<typeof parseMiiImport>) {
  return parsed.accessories?.modernCreator ? parsed.accessories.hatType : 0;
}

function thumbnailStyle(slot: number) {
  const body = savedBodyStyle();
  const style = [body, activeShadingStyle, body === "miitomo" && hasClothes()].join("/");
  const toonPack = activeShadingStyle === "toon" && body in packStyles;
  const native = (activeShadingStyle === "toon" || activeShadingStyle === "wiiu")
    && readBooleanPreference(CREATOR_NATIVE_GEOMETRY_KEY, false);
  return style + (slot ? "/hats-v2" : "") + (toonPack ? "/toon-pack-v1" : "")
    + (native ? "/native-v1" : "") + (ghostPreviewEnabled() ? "/ghost-v1" : "");
}

// Refresh stale portraits serially while the library is visible. Keep the
// previous image until its replacement is ready, including on storage errors.
async function refreshLibraryThumbnails(avatars: LibraryAvatar[], generation: number) {
  const stale = () => generation !== libraryGeneration || !appShellEl?.classList.contains("mode-library");
  for (const avatar of avatars) {
    if (stale()) return;
    try {
      const parsed = parseMiiImport(new Uint8Array(avatar.bytes));
      const slot = modernHatSlot(parsed);
      const model = localHat(slot);
      const style = thumbnailStyle(slot);
      const previous = avatar.thumbnailStyle ?? "stock/wiiu/false";
      if (!model && avatar.thumbnailDataUrl && previous === style) continue;
      const cached = model && sessionPortraits.get(avatar.id);
      const data = cached && cached.style === style ? cached.data : await renderMiiThumbnail(parsed);
      if (stale() || style !== thumbnailStyle(slot) || model !== localHat(slot)) return;
      if (model) sessionPortraits.set(avatar.id, { style, data });
      else setAvatarThumbnail(getLibraryStorage(), avatar.id, data, style);
      const thumb = avatarGridEl?.querySelector(`[data-avatar-id="${CSS.escape(avatar.id)}"] .avatar-tile__thumb`);
      if (thumb) {
        const image = new Image();
        image.src = data;
        image.alt = avatar.name;
        thumb.replaceChildren(image);
      }
    } catch (error) {
      console.warn("[MiiTuber] thumbnail refresh failed", { error });
    }
  }
}

/** Render a library thumbnail from a Mii file's raw bytes. */
async function renderMiiThumbnail(parsed: ReturnType<typeof parseMiiImport>): Promise<string> {
  const ffl = await getFflContext();
  return renderMiiThumbnailDataUrl(
    ffl,
    parsed.renderBytes,
    parsed.accessories,
    savedBodyStyle(),
    activeShadingStyle,
  );
}

async function renderAvatarBytes(miiBytes: number[], name: string, id: string, expressions: ExpressionLooks) {
  try {
    const ffl = await getFflContext();
    if (id !== currentAvatarId) return;
    setStatus("Rendering with in-process FFL.js...");
    const parsed = parseMiiImport(new Uint8Array(miiBytes));
    const loadResult = await avatarScene.loadModelFromMiiBytes(
      parsed.renderBytes,
      ffl,
      parsed.accessories,
      expressions,
    );
    if (id !== currentAvatarId) return;
    const expressionIndex = applyExpressionPose(FFLExpression.Normal, {
      pitch: 0,
      yaw: 0,
      roll: 0,
    });

    if (expressionSelect) {
      expressionSelect.disabled = loadResult.expressionCount === 0;
      expressionSelect.value = String(expressionIndex);
    }
    avatarLoaded = true;
    avatarHasExpressionVariants = loadResult.expressionCount > 0;
    setTrackingButtons();

    logRenderEvent("avatar render succeeded", {
      name,
      renderer: "ffl.js",
      ...loadResult,
    });
    if (emptyPreviewEl) emptyPreviewEl.hidden = true;
    setStatus("");
    setTrackingStatus(
      loadResult.expressionCount > 0
        ? "Ready to start tracking."
        : "Tracking needs supported avatar expressions.",
      loadResult.expressionCount > 0 ? "success" : "error",
    );
  } catch (error) {
    avatarLoaded = false;
    avatarHasExpressionVariants = false;
    setTrackingButtons();
    setStatus(userFacingError("AVATAR_RENDER_FAILED", error, {
      renderer: "ffl.js",
    }), "error");
    speakError(miiAvatarLoadErrorLine());
  }
}

window.addEventListener("beforeunload", () => {
  faceTracker.stop();
  mouseTracker.stop();
  stopLipSync();
});
