/** Errores al cambiar la contraseña, en español y sin palabras técnicas. */
export function traducirErrorContrasena(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('different from the old') || m.includes('same password') || m.includes('should be different')) {
    return 'Usa una contraseña distinta a la que ya tienes.'
  }
  if (m.includes('password should be at least')) return 'La contraseña debe tener al menos 6 caracteres.'
  if (m.includes('weak') || m.includes('pwned') || m.includes('known to be')) {
    return 'Esa contraseña es muy fácil de adivinar. Usa una más larga, con letras y números.'
  }
  if (m.includes('reauthentication') || m.includes('nonce') || m.includes('recent')) {
    return 'Por seguridad, cierra sesión, vuelve a entrar y cámbiala enseguida.'
  }
  if (m.includes('session') || m.includes('jwt') || m.includes('not authenticated')) {
    return 'Tu sesión ya venció. Vuelve a entrar e inténtalo otra vez.'
  }
  if (m.includes('rate limit') || m.includes('too many')) return 'Demasiados intentos. Espera unos minutos e inténtalo otra vez.'
  return 'No se pudo guardar la contraseña. Inténtalo de nuevo.'
}
