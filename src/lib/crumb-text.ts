// Breadcrumb crumbs read like a shell path: lowercase, with hyphens instead of spaces
// (`Franco Perez` → `franco-perez`).
export const crumbText = (label: string) =>
  label.trim().toLocaleLowerCase('es').replace(/\s+/g, '-');
