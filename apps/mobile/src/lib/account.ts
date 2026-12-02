/** D-13/SET-07: account deletion needs the exact display name typed back (trimmed). */
export const confirmsDeletion = (typed: string, name: string) =>
  name.trim() !== '' && typed.trim() === name.trim();
