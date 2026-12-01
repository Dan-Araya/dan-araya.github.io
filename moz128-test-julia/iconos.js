// Pictogramas de los controles, todos con el mismo trazo.
const trazos = {
  cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M10 2v4m4-4v4m-4 12v4m4-4v4M2 10h4m-4 4h4m12-4h4m-4 4h4"/>',
  orbit:
    '<circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-34 12 12)"/>',
  code: '<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',
  pulse: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  particles:
    '<circle cx="7" cy="6" r="2"/><circle cx="17" cy="12" r="3"/><circle cx="6" cy="18" r="2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  expand: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  step: '<path d="m5 5 10 7-10 7zm14 0v14"/>',
  reset: '<path d="M3 5v6h6M4 10a8 8 0 1 1 1 8"/>',
  restore: '<path d="M4 5v6h6M4 10a8 8 0 1 1 1 8m7-11v5l3 2"/>',
  file: '<path d="M5 3h9l5 5v13H5zm9 0v6h5"/>',
  grid:
    '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
  levels:
    '<path d="M4 18c3-8 6-12 8-12s5 4 8 12"/><path d="M8 18c1.4-4 2.6-6 4-6s2.6 2 4 6"/>',
  play: '<path d="m7 4 12 8-12 8z" fill="currentColor" stroke="none"/>',
  pause: '<path d="M8 5v14m8-14v14" stroke-width="4"/>',
};
export function icono(nombre) {
  return (
    '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    trazos[nombre] +
    "</svg>"
  );
}
