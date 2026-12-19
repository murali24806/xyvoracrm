export type AppRole = 'admin' | 'manager' | 'member' | 'client'

export function isStaffRole(role: string): boolean {
  return role === 'admin' || role === 'manager' || role === 'member'
}

export function isManagerOrAdmin(role: string): boolean {
  return role === 'admin' || role === 'manager'
}

export function isAdminRole(role: string): boolean {
  return role === 'admin'
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'admin':
      return 'Admin'
    case 'manager':
      return 'Manager'
    case 'member':
      return 'Designer / Developer'
    default:
      return 'Client'
  }
}
