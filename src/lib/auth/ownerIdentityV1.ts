export function ownerIdFromProviderSubjectV1(provider: unknown, subject: unknown): string | null {
  if (typeof subject !== "string" || subject.length === 0) return null;

  if (provider === "github" && subject.length <= 20 && !/[^0-9]/.test(subject)) {
    return `github:${subject}`;
  }
  if (provider === "google" && subject.length <= 255 && !/[^A-Za-z0-9_-]/.test(subject)) {
    return `google:${subject}`;
  }
  return null;
}

export function isOwnerIdV1(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const separator = value.indexOf(":");
  return separator > 0 && ownerIdFromProviderSubjectV1(
    value.slice(0, separator),
    value.slice(separator + 1)
  ) === value;
}
