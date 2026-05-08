import {
  FaceLandmarker,
  FilesetResolver,
  type FaceLandmarkerResult,
} from "@mediapipe/tasks-vision";

export type AttentionState = "engaged" | "distracted" | "away";

export interface AttentionResult {
  score: number; // 0..100 (smoothed)
  raw: number; // 0..100 (instant)
  state: AttentionState;
  hasFace: boolean;
  yawDeg: number;
  pitchDeg: number;
  ear: number; // eye aspect ratio (avg of both eyes)
  gazeOff: boolean;
}

let landmarkerPromise: Promise<FaceLandmarker> | null = null;

export function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const fileset = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm"
      );
      return await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
          delegate: "GPU",
        },
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        runningMode: "VIDEO",
        numFaces: 1,
      });
    })();
  }
  return landmarkerPromise;
}

// Indices for MediaPipe FaceMesh 468 landmarks
// Eye landmarks (EAR) — using 6 points per eye
const LEFT_EYE = [33, 160, 158, 133, 153, 144];
const RIGHT_EYE = [362, 385, 387, 263, 373, 380];

function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function eyeAspectRatio(
  pts: { x: number; y: number }[],
  idx: number[]
): number {
  const p1 = pts[idx[0]];
  const p2 = pts[idx[1]];
  const p3 = pts[idx[2]];
  const p4 = pts[idx[3]];
  const p5 = pts[idx[4]];
  const p6 = pts[idx[5]];
  const v = dist(p2, p6) + dist(p3, p5);
  const h = 2 * dist(p1, p4);
  return h === 0 ? 0 : v / h;
}

// Extract yaw/pitch from facial transformation matrix (row-major 4x4).
function poseFromMatrix(m: number[]): { yawDeg: number; pitchDeg: number } {
  // MediaPipe gives column-major matrix in `data` array (16 floats).
  // R is the upper-left 3x3. yaw=around Y, pitch=around X.
  // Standard extraction:
  const r00 = m[0],
    r01 = m[4],
    r02 = m[8];
  const r10 = m[1],
    r11 = m[5],
    r12 = m[9];
  const r20 = m[2],
    r21 = m[6],
    r22 = m[10];
  // Avoid unused warning
  void r00;
  void r11;
  void r22;
  void r01;
  void r10;
  // Pitch (x), Yaw (y), Roll (z) from rotation matrix.
  const pitch = Math.atan2(-r12, Math.sqrt(r02 * r02 + r22 * r22));
  const yaw = Math.atan2(r02, r22);
  const toDeg = (r: number) => (r * 180) / Math.PI;
  return { yawDeg: toDeg(yaw), pitchDeg: toDeg(pitch) };
}

function computeRaw(opts: {
  hasFace: boolean;
  yawDeg: number;
  pitchDeg: number;
  ear: number;
  gazeOff: boolean;
}): number {
  if (!opts.hasFace) return 0;
  let score = 100;
  // Head pose penalties
  const yawAbs = Math.abs(opts.yawDeg);
  const pitchAbs = Math.abs(opts.pitchDeg);
  if (yawAbs > 15) score -= Math.min(40, (yawAbs - 15) * 2.0);
  if (pitchAbs > 12) score -= Math.min(30, (pitchAbs - 12) * 1.6);
  // Eyes closed / drowsy
  if (opts.ear < 0.18) score -= 35;
  else if (opts.ear < 0.22) score -= 15;
  // Gaze off
  if (opts.gazeOff) score -= 20;
  return Math.max(0, Math.min(100, score));
}

function stateFor(score: number, hasFace: boolean): AttentionState {
  if (!hasFace) return "away";
  if (score >= 60) return "engaged";
  if (score >= 30) return "distracted";
  return "away";
}

export class AttentionTracker {
  private ema = 0;
  private alpha = 0.25;
  private noFaceFrames = 0;
  private lastResult: AttentionResult = {
    score: 0,
    raw: 0,
    state: "away",
    hasFace: false,
    yawDeg: 0,
    pitchDeg: 0,
    ear: 0,
    gazeOff: false,
  };

  process(result: FaceLandmarkerResult): AttentionResult {
    const hasFace =
      !!result.faceLandmarks && result.faceLandmarks.length > 0;
    if (!hasFace) {
      this.noFaceFrames++;
      const raw = 0;
      // Decay EMA toward zero quickly when face missing for >1s (~5 frames at 5Hz)
      if (this.noFaceFrames > 3) this.ema = this.ema * 0.6;
      else this.ema = this.ema * (1 - this.alpha) + raw * this.alpha;
      this.lastResult = {
        score: this.ema,
        raw,
        state: stateFor(this.ema, false),
        hasFace: false,
        yawDeg: 0,
        pitchDeg: 0,
        ear: 0,
        gazeOff: false,
      };
      return this.lastResult;
    }
    this.noFaceFrames = 0;
    const lm = result.faceLandmarks[0];
    const ear =
      (eyeAspectRatio(lm, LEFT_EYE) + eyeAspectRatio(lm, RIGHT_EYE)) / 2;

    let yawDeg = 0;
    let pitchDeg = 0;
    const tm = result.facialTransformationMatrixes?.[0];
    if (tm && tm.data) {
      const pose = poseFromMatrix(Array.from(tm.data));
      yawDeg = pose.yawDeg;
      pitchDeg = pose.pitchDeg;
    }

    // Approximate gaze using iris-ish points (468/473) vs eye corners.
    let gazeOff = false;
    if (lm.length >= 478) {
      const leftIris = lm[468];
      const leftL = lm[33];
      const leftR = lm[133];
      const rightIris = lm[473];
      const rightL = lm[362];
      const rightR = lm[263];
      const leftRatio =
        (leftIris.x - leftL.x) / Math.max(1e-6, leftR.x - leftL.x);
      const rightRatio =
        (rightIris.x - rightL.x) / Math.max(1e-6, rightR.x - rightL.x);
      const avg = (leftRatio + rightRatio) / 2;
      // ~0.5 means looking center; <0.32 or >0.68 = looking sideways
      if (avg < 0.32 || avg > 0.68) gazeOff = true;
    }

    const raw = computeRaw({ hasFace, yawDeg, pitchDeg, ear, gazeOff });
    this.ema = this.ema * (1 - this.alpha) + raw * this.alpha;
    this.lastResult = {
      score: this.ema,
      raw,
      state: stateFor(this.ema, true),
      hasFace: true,
      yawDeg,
      pitchDeg,
      ear,
      gazeOff,
    };
    return this.lastResult;
  }

  current(): AttentionResult {
    return this.lastResult;
  }
}
