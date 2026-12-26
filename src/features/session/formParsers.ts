export { parseNonNegativeInt, parseOptionalNonNegativeInt } from '../../domain/sessionDraft';

export function defaultMemberLabel(index: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  return `友達${letters[index] ?? String(index + 1)}`;
}
