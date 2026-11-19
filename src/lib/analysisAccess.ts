// Shared account requirement; sample media and anonymous sandbox keys never bypass it.
export const LOGIN_REQUIRED = {
  error: "Sign in or register to analyze images and videos, including the sample clip.",
  code: "LOGIN_REQUIRED",
};

export function canAnalyze(userId: string | null | undefined): userId is string {
  return typeof userId === "string" && userId.trim().length > 0;
}