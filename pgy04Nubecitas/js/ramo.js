import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { crearFlores } from './flor.js';
import { TALLO, HOJA, geoTallo, geoHoja } from './hoja.js';

// ═════════ PANEL DE CONTROL DEL RAMO (1 unidad = 1 cm) ═════════
export const RAMO = {
  semilla: 5,          // otra semilla = otro ramo
  tallos: 190,          // tallos principales (más = más nube)
  niveles: 5,          // veces que se divide cada tallo (5 = muchísimas flores)
  tamanoFlor: 0.65,
  botones: 0.2,        // proporción de botones
  radio: 17,           // tamaño de la nube
  ancho: 1.6,          // 1 = esfera; menor = más delgada
  alto: 1.0,           // 1.2 = ovalada hacia arriba
  relleno: 0.3,        // 0 = solo cáscara, 1 = también por dentro
  irregular: 0.2,      // bultos de la silueta
  centroY: 20,         // altura del centro de la nube
  largoTallos: 6,      // largo del manojo de tallos que se ve abajo
  envoltura: false,    // papel (actívalo en el panel si lo quieres)
  liston: false,       // listón de lino
  colorPapel: '#d6c1a2',
  colorListon: '#e3d6c0'
};
const CELDA = 17;      // tamaño de cada bloque de flores (para ocultar los que no se ven)
// ══════════════════════════════════════════════════════════════

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function texturaTela(hilos, repetir) {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f2f2';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const tono = Math.random() < 0.5 ? 255 : 170;
    g.fillStyle = `rgba(${tono},${tono},${tono},0.35)`;
    const largo = 3 + Math.random() * hilos, h = i % 2;
    g.fillRect(Math.random() * 512, Math.random() * 512, h ? largo : 2, h ? 2 : largo);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repetir, repetir);
  return t;
}
const tela = (color, hilos, repetir) => {
  const map = texturaTela(hilos, repetir);
  return new THREE.MeshStandardMaterial({ color, map, bumpMap: map, bumpScale: 1.5, roughness: 0.95, side: THREE.DoubleSide });
};

function superficie(fn, nx, ny) {
  const geo = new THREE.PlaneGeometry(1, 1, nx, ny);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const p = fn(uv.getX(i), uv.getY(i));
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// Papel: una hoja detrás y dos solapas cruzadas delante (cubre los 360°)
function crearPapel(mat) {
  const hoja = (a0, a1, borde, extra) => superficie((s, t) => {
    const a = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(a0, a1, s));
    const y = THREE.MathUtils.lerp(-7.5, borde(s), t), sube = Math.max(y, 0);
    const ancho = 1.7 + sube * 0.8 + Math.max(-y, 0) * 0.13 + extra;
    const fondo = 1.3 + sube * 0.28 + extra;
    const arruga = 0.15 * Math.sin(s * 17 + y * 0.7) * Math.min(1, sube / 3);
    return V(ancho * Math.sin(a), y, fondo * Math.cos(a) + arruga);
  }, 48, 40);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(hoja(95, 265, s => 10 + 2.5 * Math.abs(s - 0.5), 0), mat),
        new THREE.Mesh(hoja(-100, 22, s => THREE.MathUtils.lerp(9.5, 0.8, s), 0.1), mat),
        new THREE.Mesh(hoja(-22, 100, s => THREE.MathUtils.lerp(0.8, 9.5, s), 0.25), mat));
  return g;
}

// Listón de lino con bordes deshilachados
function crearListon(mat, rnd) {
  const hilo = new THREE.LineBasicMaterial({ color: RAMO.colorListon });
  const g = new THREE.Group();
  const cinta = (puntos, ancho) => {
    const curva = new THREE.CatmullRomCurve3(puntos.map(p => V(...p)));
    const en = (s, t) => {
      const p = curva.getPoint(s), d = curva.getTangent(s);
      p.z += 0.2 * Math.sin(s * 9 + t * 2);
      return p.add(V(-d.y, d.x, 0).normalize().multiplyScalar((t - 0.5) * ancho));
    };
    g.add(new THREE.Mesh(superficie(en, 60, 8), mat));
    const flecos = [];
    for (let i = 0; i < 160; i++) {
      const borde = i % 2, p = en(rnd(), borde);
      flecos.push(p, p.clone().add(V((rnd() - 0.5) * 0.35, (borde ? 1 : -1) * rnd() * 0.25, 0)));
    }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(flecos), hilo));
  };
  for (const l of [-1, 1]) {
    cinta([[0, 0.3, 2.1], [l * 3, 1.3, 2.4], [l * 6.8, 1.1, 2], [l * 6.8, -0.8, 2], [l * 3.5, -0.9, 2.3], [0, -0.2, 2.1]], 1.5);
    cinta([[0, -0.3, 2.3], [l * 2.8, -2, 2.7], [l * 6.6, -5.8, 2.2]], 1.8);
    cinta([[0, -0.5, 1.9], [l * 1.1, -3.5, 2.2], [l * 1.8, -7.8, 2]], 2);
  }
  cinta([[-2.1, 0, 0.9], [-1.2, -0.1, 1.9], [0, 0, 2.2], [1.2, -0.1, 1.9], [2.1, 0, 0.9]], 1.4);
  for (let i = 0; i < 3; i++) {
    const n = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.3, 12, 24), mat);
    n.position.set((i - 1) * 0.35, 0, 2.5);
    n.rotation.set(0.3, 1.1, (i - 1) * 0.4);
    g.add(n);
  }
  return g;
}

export function crearRamo() {
  let s = RAMO.semilla * 7919 + 104729;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const azar = (a, b) => a + rnd() * (b - a);
  const tallos = [], hojas = [], flores = [];
  const arriba = V(0, 1, 0);
  // suma de largos de todos los niveles, para repartir bien la distancia
  const serie = (1 - 0.72 ** RAMO.niveles) / 0.28;

  const hoja = (p, dir, largo) => {
    const q = new THREE.Quaternion().setFromUnitVectors(arriba, dir.clone().add(V(azar(-1, 1), 0, azar(-1, 1))).normalize());
    hojas.push(geoHoja(largo).applyQuaternion(q).translate(p.x, p.y, p.z));
  };
  const terminar = (punto, dir) => {
    // las flores miran hacia afuera de la nube
    const afuera = punto.clone().sub(V(0, RAMO.centroY, 0)).normalize();
    const eje = dir.clone().multiplyScalar(0.5).add(afuera).add(V(azar(-0.3, 0.3), azar(-0.2, 0.3), azar(-0.3, 0.3))).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(arriba, eje);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(arriba, azar(0, 6.3)));
    const boton = rnd() < RAMO.botones;
    const e = RAMO.tamanoFlor * azar(0.82, 1.15) * (boton ? 0.7 : 1);
    flores.push({ boton, apertura: azar(0.85, 1.08), matriz: new THREE.Matrix4().compose(punto, q, V(e, e, e)) });
  };
  const ramificar = (punto, dir, largo, grosor, nivel) => {
    const fin = punto.clone().addScaledVector(dir, largo);
    const medio = punto.clone().lerp(fin, 0.5).add(V(azar(-1, 1), azar(-0.4, 0.8), azar(-1, 1)).multiplyScalar(largo * 0.08));
    tallos.push(geoTallo(punto, medio, fin, grosor));
    if (nivel >= RAMO.niveles || (nivel >= 2 && rnd() < 0.08)) return terminar(fin, dir);
    if (nivel === 2 && rnd() < 0.2) hoja(fin, dir, azar(1.2, 2.2));
    const giro = azar(0, 6.3);
    for (let i = 0; i < 2; i++) {
      const lado = V(1, 0, 0).cross(dir).normalize().applyAxisAngle(dir, giro + i * Math.PI);
      const d = dir.clone().applyAxisAngle(lado, azar(0.4, 0.8));
      ramificar(fin, d.normalize(), largo * azar(0.62, 0.82), Math.max(0.035, grosor * 0.7), nivel + 1);
    }
  };

  // Cada tallo apunta a un lugar distinto de la nube (reparto uniforme en la esfera)
  const R = RAMO.radio, C = V(0, RAMO.centroY, 0), N = RAMO.tallos;
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + rnd()) / N, r = Math.sqrt(1 - y * y), fi = i * 2.39996 + rnd() * 0.5;
    const x = Math.cos(fi) * r, z = Math.sin(fi) * r;
    const bulto = 1 + RAMO.irregular * (Math.sin(3.1 * x + 1.7) * Math.sin(2.3 * y + 0.4) + 0.6 * Math.sin(2.7 * z + 2.1)) / 1.6;
    const f = (1 - RAMO.relleno) * 0.75 + RAMO.relleno * Math.cbrt(rnd()) + 0.25 * (1 - RAMO.relleno);
    const meta = C.clone().add(V(x * R * RAMO.ancho * f * bulto, y * R * RAMO.alto * f * bulto, z * R * RAMO.ancho * f * bulto));
    const a = Math.atan2(meta.x, meta.z);
    const base = V(-Math.sin(a) * 1.5 + azar(-0.3, 0.3), -RAMO.largoTallos + azar(-1, 1), -Math.cos(a) * 0.6 + azar(-0.4, 0.4));
    const nudo = V(Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7 * 0.5);
    const horquilla = nudo.clone().lerp(meta, 0.58);
    tallos.push(geoTallo(base, nudo, horquilla, 0.13));
    if (rnd() < 0.3) hoja(horquilla, meta.clone().sub(horquilla).normalize(), azar(2, 3.2));
    const resto = meta.clone().sub(horquilla);
    ramificar(horquilla, resto.clone().normalize(), resto.length() * 1.15 / serie, 0.085, 1);
  }

  // Las flores se agrupan por bloques: cada flor mantiene todo su detalle,
  // y la tarjeta gráfica se salta los bloques que no están en pantalla.
  const bloques = new Map();
  flores.forEach(f => {
    const e = f.matriz.elements;
    const clave = [e[12], e[13], e[14]].map(v => Math.floor(v / CELDA)).join(',');
    if (!bloques.has(clave)) bloques.set(clave, []);
    bloques.get(clave).push(f);
  });

  const nube = new THREE.Group();
  nube.add(new THREE.Mesh(mergeGeometries(tallos), new THREE.MeshStandardMaterial({ color: TALLO.color, roughness: TALLO.rugosidad })));
  bloques.forEach(lista => nube.add(crearFlores(lista, rnd)));
  if (hojas.length) nube.add(new THREE.Mesh(mergeGeometries(hojas),
    new THREE.MeshStandardMaterial({ color: HOJA.color, roughness: 0.8, side: THREE.DoubleSide })));

  const matPapel = tela(RAMO.colorPapel, 8, 2), matListon = tela(RAMO.colorListon, 20, 1);
  const papel = crearPapel(matPapel), liston = crearListon(matListon, rnd);
  papel.visible = RAMO.envoltura;
  liston.visible = RAMO.liston;

  const grupo = new THREE.Group();
  grupo.add(nube, papel, liston);
  Object.assign(grupo.userData, { total: flores.length, papel, liston, matPapel, matListon });
  return grupo;
}