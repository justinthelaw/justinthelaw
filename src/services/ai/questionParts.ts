/**
 * Split clearly independent questions. Leave coordinated, quoted, and
 * reference-dependent questions intact so the model retains their context.
 */
export function splitIndependentQuestions(input: string): string[] {
  if (/["`]/.test(input)) return [input];
  const parts = input.split(
    /(?<=\?)\s+(?=(?:what|when|where|who|which|why|how|is|was|were|does|did|do|has|have|can|could)\b)/i,
  );
  if (parts.length > 4 || parts.some((part) => /\b(?:that|those|then|there|former|latter|it)\b/i.test(part))) {
    return [input];
  }
  return parts;
}
