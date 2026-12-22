export function requireEffectiveDate(value: string | undefined): string {
  if (
    !value ||
    !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ||
    Number.isNaN(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  ) {
    throw new Error("Commercial V2 requires a valid effective date (YYYY-MM-DD)");
  }
  return value;
}
