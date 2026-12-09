/**
 * Model configuration for the in-browser chatbot.
 */

import answerPolicy from "./profile-answer-policy.json" with { type: "json" };

/**
 * HuggingFace model ID used by the browser worker.
 */
export const MODEL_ID = "justinthelaw/teapot-profile-qa-browser-1024";

/** Immutable candidate revision, available only in an opted-in preview build. */
export const CANDIDATE_MODEL_REVISION = "84c8f306f5055d8d7b291c8ac469fa4d73270155";
const useCandidate = process.env.NEXT_PUBLIC_PROFILE_MODEL_PREVIEW === "1";
export const MODEL_REVISION = useCandidate ? CANDIDATE_MODEL_REVISION : "main";

/**
 * User-friendly display name for the configured model.
 */
export const MODEL_DISPLAY_NAME = "Profile-QA Teapot";

/**
 * Approximate transfer size for one browser-compatible model dtype.
 *
 * The preview encoder and decoder are about 444 MB and 589 MB.
 * A dtype fallback can require downloading a second set of the same size.
 */
export const MODEL_DOWNLOAD_SIZE_MB = useCandidate ? 1034 : 820;

export type ModelDtype = "fp32" | "int8" | "uint8" | "q4";

/**
 * Get the preferred dtype for browser loading.
 * Browser loading defaults to int8 because q4 artifacts can be less reliable
 * across browsers and runtimes.
 */
export function getDeviceSpecificDtype(_viewportWidth?: number): ModelDtype {
  return "int8";
}

/**
 * Ordered dtype options to try, with the preferred dtype first.
 * Automatic fallback skips q4 for broad browser reliability. fp32 is kept for
 * explicit/manual diagnostics.
 */
export function getDtypeFallbackOrder(preferredDtype: ModelDtype): ModelDtype[] {
  if (preferredDtype === "uint8") {
    return ["uint8", "int8"];
  }
  if (preferredDtype === "int8") {
    return ["int8", "uint8"];
  }
  if (preferredDtype === "q4") {
    return ["int8", "uint8"];
  }
  return ["fp32", "int8", "uint8"];
}

/**
 * Application ceiling. The worker also honors the loaded tokenizer's limit.
 */
export const MODEL_CONTEXT_LIMIT = useCandidate ? answerPolicy.contextLimit : 1024;
