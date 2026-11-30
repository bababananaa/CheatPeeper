// The backend returns a plain role string. These helpers keep the mapping from
// roles to landing pages in one place so login, guards, and redirects agree.
export function homePath(role: string): string {
  if (role === 'teacher') return '/teacher'
  if (role === 'student') return '/student'
  return '/unsupported'
}

export function roleLabel(role: string): string {
  if (role === 'teacher') return 'Teacher'
  if (role === 'student') return 'Student'
  return role
}
