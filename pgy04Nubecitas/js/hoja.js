import * as THREE from 'three';

// ═════════ PANEL DE CONTROL DE TALLOS Y HOJAS ═════════
export const TALLO = { color: '#6f8d55', rugosidad: 0.8 };
export const HOJA = { color: '#809a78', ancho: 0.34 };
// ══════════════════════════════════════════════════════

// Tubo curvo de a hasta b, que pasa por el punto medio m
export function geoTallo(a, m, b, grosor) {
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, b]), 10, grosor, 6);
}

// Hoja lanceolada: estrecha, de bordes lisos y puntas afiladas
export function geoHoja(largo) {
  const geo = new THREE.PlaneGeometry(1, 1, 6, 16);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2 - 1, v = uv.getY(i);
    const medio = HOJA.ancho / 2 * Math.sin(Math.PI * v ** 0.8) + 0.015 * (1 - v);
    pos.setXYZ(i, u * medio, v * largo, Math.abs(u) * medio * 0.6 + 0.18 * largo * v * v);
  }
  geo.computeVertexNormals();
  return geo;
}