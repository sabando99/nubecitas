import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PETALO, crearPetalo } from './petalo.js';

// ═════════ PANEL DE CONTROL DE LA FLOR (1 unidad = 1 cm) ═════════
export const FLOR = {
  anchoPetalo: 0.68,      // más = pétalos más redondos y juntos
  inclinacion: 77,        // grados de apertura (90 = plana)
  copa: 0.3,              // 0 = plano, 0.6 = forma de cuchara
  curva: 0.23,            // dobla el pétalo a lo largo
  muesca: 0.02,           // hendidura en la punta
  colorCentro: '#ffed94',
  colorEstambre: '#fff9e5',
  colorCaliz: '#7b9465'
};
// ════════════════════════════════════════════════════════════════

const mate = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...extra });

function geoCaliz(cierre) {
  const perfil = [[0.04, 0], [0.13, 0.06], [0.19, 0.16], [0.21, 0.27], [0.2, 0.38]]
    .map(p => new THREE.Vector2(...p));
  const geo = new THREE.LatheGeometry(perfil, 20);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const t = pos.getY(i) / 0.36;
    const pico = (0.5 + 0.3 * Math.cos(8 * Math.atan2(pos.getX(i), pos.getZ(i)))) ** 2;
    const k = 1 - cierre * THREE.MathUtils.smoothstep(t, 0.45, 1) * 0.92;
    pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) + pico * 0.09 * t ** 4, pos.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// Diez estambres finos unidos en una sola geometría
function geoEstambres() {
  const partes = [];
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI / 5, r = i % 2 ? 0.09 : 0.34;
    const punta = new THREE.Vector3(Math.cos(a) * r, i % 2 ? 0.62 : 0.72, Math.sin(a) * r);
    const curva = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0.001, 0.3, 0.01), new THREE.Vector3(punta.x * 0.8, 0.75, punta.z * 0.3), punta);
    partes.push(new THREE.TubeGeometry(curva, 8, 0.009, 4));
    partes.push(new THREE.SphereGeometry(0.027, 8, 6).translate(punta.x, punta.y, punta.z));
  }
  return mergeGeometries(partes);
}

// Recibe una lista de {matriz, boton, apertura} y dibuja todo con instancias:
// cada flor conserva el detalle completo, pero la tarjeta gráfica trabaja poco.
export function crearFlores(lista, rnd) {
  const grupo = new THREE.Group();
  const petalos = [0, 1, 2].map(() => crearPetalo({
    ...PETALO,
    ancho: FLOR.anchoPetalo * (1.42 + rnd() * 0.16),
    base: 0.14, redondez: 0.2, muesca: FLOR.muesca + rnd() * 0.14,
    ondas: 0, rizo: 0, copa: FLOR.copa + (rnd() - 0.9) * 0.15, arco: FLOR.curva + (rnd() - 1.0) * 0.79,
    colorBase: '#cfdca8', numVenas: 5, intensidadVenas: 0.25,
    relieve: 0.3, translucidez: PETALO.translucidez + 0.3
  }));

  const matrices = [[], [], []], partes = { caliz: [], centro: [], estambres: [], cerrado: [], punta: [] };
  const local = new THREE.Object3D();
  lista.forEach((f, n) => {
    if (f.boton) {
      partes.cerrado.push(f.matriz);
      if (rnd() < 0.45) partes.punta.push(f.matriz);
      return;
    }
    partes.caliz.push(f.matriz);
    partes.centro.push(f.matriz);
    partes.estambres.push(f.matriz);
    for (let i = 0; i < 5; i++) { // exactamente cinco pétalos
      const giro = i * Math.PI * 2 / 5 + (rnd() - 0.5) * 0.12;
      const angulo = THREE.MathUtils.degToRad(FLOR.inclinacion * f.apertura + (rnd() - 0.5) * 8);
      local.position.set(-Math.sin(giro) * 0.05, 0.27 + i * 0.004, -Math.cos(giro) * 0.05);
      local.rotation.set(-angulo, giro, 0, 'YXZ');
      local.updateMatrix();
      matrices[(n + i) % 3].push(f.matriz.clone().multiply(local.matrix));
    }
  });

  const instanciar = (geo, mat, ms) => {
    const malla = new THREE.InstancedMesh(geo, mat, ms.length);
    ms.forEach((m, i) => malla.setMatrixAt(i, m));
    malla.computeBoundingSphere();
    grupo.add(malla);
  };
  petalos.forEach((p, i) => instanciar(p.geometry, p.material, matrices[i]));
  const verde = mate(FLOR.colorCaliz, { side: THREE.DoubleSide });
  instanciar(geoCaliz(0), verde, partes.caliz);
  instanciar(geoCaliz(1), verde, partes.cerrado);
  instanciar(new THREE.SphereGeometry(0.13, 26, 12).translate(0, 0.28, 0), mate(FLOR.colorCentro), partes.centro);
  instanciar(geoEstambres(), mate(FLOR.colorEstambre), partes.estambres);
  instanciar(new THREE.SphereGeometry(0.31, 16, 12).scale(1, 1.3, 1).translate(0, 0.31, 0), mate('#eef0dc'), partes.punta);
  return grupo;
}