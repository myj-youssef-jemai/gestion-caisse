/** Règle des mots de passe, partagée par l'application et le script `npm run user`. */
export const PASSWORD_RULE = "8 caractères minimum, avec au moins une lettre et un chiffre.";

/** Retourne le message d'erreur, ou null si le mot de passe est valable. */
export function validatePassword(pw: string): string | null {
  if (pw.length < 8 || pw.length > 128 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return PASSWORD_RULE;
  return null;
}
