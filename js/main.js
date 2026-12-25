import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import GUI from 'three/addons/libs/lil-gui.module.min.js';
import { PETALO, dirContraluz } from './petalo.js';
import { FLOR } from './flor.js';
import { RAMO, crearRamo } from './ramo.js';
import { VIENTO, INTRO, aplicarViento, actualizarViento, repetirAparicion, progresoAparicion } from './viento.js';
import { SOBRES, iniciarCartas, crearSobres, actualizarCartas, cartasOcupadas } from './cartas.js';
import { SONIDO, iniciarSonido, actualizarSonido, aplicarVolumenes } from './sonido.js';

// ═════════ PANEL DE CONTROL DE LA ESCENA ═════════
const ESCENA = {
  luzPrincipal: 1.7, luzAmbiente: 1.1, luzTrasera: 1.6, colorLuz: '#ffe2c2', colorTrasera: '#ff9a6e',
  girar: true, velocidad: 0.1   // giro automático (se detiene mientras tocas)
};
// Fondo de atardecer: arriba noche índigo, abajo horizonte naranja (el ramo queda sobre los tonos oscuros)
const FONDO = { cielo: '#14123a', alto: '#3b2263', medio: '#8a3f6e', horizonte: '#f08a52', sol: '#ffc58a' };
// Partículas flotando
const PART = { cantidad: 450, tamano: 0.35, velocidad: 1.0, color: '#ffe9c4', brillo: 0.85 };
const CAMARA = { zoomMin: 1.2, zoomMax: 220, suavidad: 0.07, altura: 15 };
// ═════════════════════════════════════════════════

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.NeutralToneMapping;
document.body.appendChild(renderer.domElement);
const aplicarFondo = () => document.body.style.background =
  `radial-gradient(ellipse at 50% 108%, ${FONDO.sol} 0%, ${FONDO.sol}00 55%), ` +
  `linear-gradient(to bottom, ${FONDO.cielo} 0%, ${FONDO.alto} 30%, ${FONDO.medio} 58%, ${FONDO.horizonte} 100%)`;
aplicarFondo();

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.01, 900);
camera.position.set(0, CAMARA.altura, Math.max(120, 62 / camera.aspect));

const controles = new OrbitControls(camera, renderer.domElement);
controles.target.set(0, CAMARA.altura, 0);
controles.enableDamping = true;
controles.dampingFactor = CAMARA.suavidad;
controles.minDistance = CAMARA.zoomMin;
controles.maxDistance = CAMARA.zoomMax;
controles.zoomToCursor = true;        // el zoom va hacia donde apuntas
let pausa = 0;
let tocado = false; // si tocas la pantalla, la cámara de entrada se detiene
const radioFinal = camera.position.distanceTo(controles.target);
controles.addEventListener('start', () => { pausa = Infinity; tocado = true; });
controles.addEventListener('end', () => pausa = performance.now() + 3500);
iniciarCartas(camera, controles, renderer.domElement);

const ambiente = new THREE.HemisphereLight('#ffe3cf', '#4a2650', ESCENA.luzAmbiente);
const principal = new THREE.DirectionalLight(ESCENA.colorLuz, ESCENA.luzPrincipal);
principal.position.set(-2, 3, 3);
const trasera = new THREE.DirectionalLight(ESCENA.colorTrasera, ESCENA.luzTrasera);
trasera.position.set(2, 1.5, -3);
scene.add(ambiente, principal, trasera);

// ── Partículas ──
function circuloSuave() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, 'rgba(255,255,255,1)');
  d.addColorStop(0.4, 'rgba(255,255,255,0.5)');
  d.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
let particulas, velocidades;
function crearParticulas() {
  if (particulas) { scene.remove(particulas); particulas.geometry.dispose(); }
  const n = PART.cantidad, pos = new Float32Array(n * 3);
  velocidades = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.283, r = 25 + Math.random() * 70;
    pos.set([Math.cos(a) * r, -30 + Math.random() * 100, Math.sin(a) * r], i * 3);
    velocidades[i] = 0.4 + Math.random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  particulas = new THREE.Points(geo, new THREE.PointsMaterial({
    map: circuloSuave(), color: PART.color, size: PART.tamano, transparent: true,
    opacity: PART.brillo, depthWrite: false, blending: THREE.AdditiveBlending }));
  particulas.frustumCulled = false;
  scene.add(particulas);
}
crearParticulas();

// ── Ramo ──
let ramo;
function reconstruir() {
  if (ramo) {
    scene.remove(ramo);
    ramo.traverse(o => {
      if (!o.geometry) return;
      o.geometry.dispose();
      o.material.map?.dispose();
      o.material.bumpMap?.dispose();
      o.material.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
  }
  ramo = crearRamo();
  aplicarViento(ramo.children[0]); // solo la nube de flores, no el papel
  const sobres = crearSobres(); // las cartas escondidas en el ramo
  ramo.add(sobres);
  aplicarViento(sobres);
  scene.add(ramo);
  INFO.flores = ramo.userData.total;
}
const INFO = { flores: 0, triangulos: '', fps: 0 };
reconstruir();

// ── Panel: todo se puede modificar ──
const gui = new GUI({ title: 'Mi ramo' });
const rebuild = c => c.onFinishChange(reconstruir);
const fr = gui.addFolder('Nube de ramas (recalcula)');
[['semilla', 1, 200, 1], ['tallos', 10, 140, 1], ['niveles', 2, 5, 1], ['radio', 8, 30], ['centroY', 8, 35], ['largoTallos', 1, 16],
 ['ancho', 0.4, 1.4], ['alto', 0.5, 1.6], ['relleno', 0, 1], ['irregular', 0, 0.6],
 ['tamanoFlor', 0.4, 1.1], ['botones', 0, 0.6]].forEach(([k, a, b, p]) => rebuild(fr.add(RAMO, k, a, b, p)));
const ff = gui.addFolder('Flor (recalcula)');
[['anchoPetalo', 0.3, 0.9], ['inclinacion', 30, 95], ['copa', -0.2, 0.8], ['curva', -0.4, 0.4],
 ['muesca', 0, 0.15]].forEach(([k, a, b]) => rebuild(ff.add(FLOR, k, a, b)));
['colorCentro', 'colorEstambre', 'colorCaliz'].forEach(k => rebuild(ff.addColor(FLOR, k)));
rebuild(ff.addColor(PETALO, 'colorPetalo'));
rebuild(ff.add(PETALO, 'translucidez', 0, 1.5));
const fe = gui.addFolder('Envoltura');
fe.add(RAMO, 'envoltura').onChange(v => ramo.userData.papel.visible = v);
fe.add(RAMO, 'liston').onChange(v => ramo.userData.liston.visible = v);
fe.addColor(RAMO, 'colorPapel').onChange(v => ramo.userData.matPapel.color.set(v));
fe.addColor(RAMO, 'colorListon').onChange(v => ramo.userData.matListon.color.set(v));
const fl = gui.addFolder('Luz y fondo');
fl.add(ESCENA, 'luzPrincipal', 0, 4).onChange(v => principal.intensity = v);
fl.add(ESCENA, 'luzTrasera', 0, 4).onChange(v => trasera.intensity = v);
fl.add(ESCENA, 'luzAmbiente', 0, 3).onChange(v => ambiente.intensity = v);
fl.addColor(ESCENA, 'colorLuz').onChange(v => principal.color.set(v));
fl.addColor(ESCENA, 'colorTrasera').onChange(v => trasera.color.set(v));
['cielo', 'alto', 'medio', 'horizonte', 'sol'].forEach(k => fl.addColor(FONDO, k).onChange(aplicarFondo));
const fp = gui.addFolder('Partículas');
fp.add(PART, 'cantidad', 0, 1500, 1).onFinishChange(crearParticulas);
fp.add(PART, 'tamano', 0.1, 1.5).onChange(v => particulas.material.size = v);
fp.add(PART, 'brillo', 0, 1).onChange(v => particulas.material.opacity = v);
fp.add(PART, 'velocidad', 0, 4);
fp.addColor(PART, 'color').onChange(v => particulas.material.color.set(v));
const fv = gui.addFolder('Viento');
fv.add(VIENTO, 'activo');
fv.add(VIENTO, 'fuerza', 0, 3);
fv.add(VIENTO, 'velocidad', 0, 3);
const fs = gui.addFolder('Sonido');
fs.add(SONIDO, 'volumenMusica', 0, 1).onChange(aplicarVolumenes);
fs.add(SONIDO, 'viento');
fs.add(SONIDO, 'volumenViento', 0, 1);
fs.add(SONIDO, 'campanitas');
fs.add(SONIDO, 'volumenCampanitas', 0, 0.4).onChange(aplicarVolumenes);
const fc = gui.addFolder('Cartas');
[['tamano', 0.5, 2], ['profundidad', 0.7, 1]].forEach(([k, a, b]) => rebuild(fc.add(SOBRES, k, a, b)));
['color', 'sello'].forEach(k => rebuild(fc.addColor(SOBRES, k)));
fc.add(SOBRES, 'brillo', 0, 1.5);
fc.add(SOBRES, 'alejarse', 4, 30);
fc.add(SOBRES, 'duracionVuelo', 0.4, 4);
const fn = gui.addFolder('Animación de entrada');
fn.add(INTRO, 'activa');
fn.add(INTRO, 'duracion', 2, 20);
fn.add(INTRO, 'camara');
fn.add(INTRO, 'distanciaInicial', 10, 100);
fn.add({ repetir: () => { repetirAparicion(); tocado = false; } }, 'repetir').name('▶ Repetir animación');
const fg = gui.addFolder('Cámara');
fg.add(ESCENA, 'girar');
fg.add(ESCENA, 'velocidad', 0, 3);
const fi = gui.addFolder('Rendimiento');
['flores', 'triangulos', 'fps'].forEach(k => fi.add(INFO, k).listen().disable());
if (innerWidth < 700) gui.close();
iniciarSonido(document.getElementById('sonido'));

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

let antes = performance.now(), cuadros = 0, acum = 0;
renderer.setAnimationLoop(() => {
  const ahora = performance.now(), dt = Math.min((ahora - antes) / 1000, 0.1);
  antes = ahora;
  controles.autoRotate = ESCENA.girar && ahora > pausa && !cartasOcupadas();
  actualizarViento(dt);
  const entrando = INTRO.camara && INTRO.activa && !tocado && !cartasOcupadas() && progresoAparicion() < 1;
  controles.autoRotateSpeed = ESCENA.velocidad * 2 + (entrando ? (1 - progresoAparicion()) * 5 : 0);
  if (entrando) { // la cámara empieza cerca y se aleja suavemente
    const e = 1 - (1 - progresoAparicion()) ** 3;
    camera.position.sub(controles.target).setLength(THREE.MathUtils.lerp(INTRO.distanciaInicial, radioFinal, e))
      .add(controles.target);
  }
  actualizarSonido();
  actualizarCartas(dt, ahora / 1000);
  controles.update();
  camera.updateMatrixWorld();
  dirContraluz.value.copy(trasera.position).normalize().transformDirection(camera.matrixWorldInverse);

  const p = particulas.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let y = p.getY(i) + velocidades[i] * PART.velocidad * dt * 2.5;
    if (y > 70) y = -30;
    p.setY(i, y);
    p.setX(i, p.getX(i) + Math.sin(ahora * 0.0004 + i) * 0.01 * PART.velocidad);
  }
  p.needsUpdate = true;

  renderer.render(scene, camera);
  cuadros++; acum += dt;
  if (acum > 0.5) {
    INFO.fps = Math.round(cuadros / acum);
    INFO.triangulos = (renderer.info.render.triangles / 1e6).toFixed(2) + ' M visibles';
    cuadros = 0; acum = 0;
  }
});