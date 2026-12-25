import * as THREE from 'three';
import { RAMO } from './ramo.js';
import { progresoAparicion } from './viento.js';

// ═════════════════════════════════════════════════════════════
//  AQUÍ ESCRIBES TUS CARTAS. Cada línea { ... } es un sobre en el ramo.
//  Puedes agregar, quitar o cambiar las que quieras (3, 8, 20...).
//    titulo: el encabezado de la carta
//    texto:  el mensaje (usa \n para saltar de línea)
//    firma:  opcional, aparece al final a la derecha
//    foto:   opcional, ruta de una imagen, por ejemplo 'fotos/nosotros.jpg'
// ═════════════════════════════════════════════════════════════
export const CARTAS = [
  { titulo: 'Para ti', texto: 'Este es un mensaje de ejemplo.\nCámbialo por lo que quieras decirle.', firma: 'Con cariño' },
  { titulo: 'Por qué flores de nube', texto: 'Ejemplo: escribe aquí por qué estas flores te hacen pensar en ella.', firma: '' },
  { titulo: 'Un recuerdo', texto: 'Ejemplo: cuenta un momento que nunca quieres olvidar.', firma: '' },
  { titulo: 'Lo que admiro de ti', texto: 'Ejemplo: tres cosas que te encantan de ella.', firma: '' },
  { titulo: 'Un deseo', texto: 'Ejemplo: lo que le deseas para este año.', firma: 'Siempre tuyo' }
];
// Carta final: aparece sola cuando ella haya leído todas. Pon null para quitarla.
export const FINAL = { titulo: 'Eso es todo, por ahora', texto: 'Ejemplo: un último mensaje para cerrar.', firma: '' };

// ═════════ PANEL DE CONTROL DE LOS SOBRES ═════════
export const SOBRES = {
  color: '#f4e7cf',        // color del papel
  sello: '#c4585f',        // color del sello de corazón
  para: 'Para ti',         // texto escrito en el reverso del sobre
  tamano: 1.0,             // 1 = 3.4 cm de ancho (las flores miden ~1.3 cm)
  profundidad: 0.93,       // 1 = justo en la superficie de la nube, menos = más escondidos
  brillo: 0.9,             // destello que delata dónde hay un sobre (0 = sin destello)
  alejarse: 11,            // distancia de la cámara al abrir (cm)
  duracionVuelo: 1.3       // segundos que tarda la cámara en acercarse
};
const TEXTO = { contador: n => `✉  ${n} de ${CARTAS.length}`, pista: 'Hay sobres escondidos entre las flores' };
// ═══════════════════════════════════════════════════

let camara, controles, lienzo, panel, contador, pista;
let sobres = [], hitboxes = [], leidas = 0, finalMostrado = false;
let estado = 'libre';               // libre → yendo → leyendo → volviendo
let vuelo = null, abierta = null, tiempoPista = null;
const raycaster = new THREE.Raycaster();
const ease = t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
export const cartasOcupadas = () => estado !== 'libre';

// ── Dibujo de las caras del sobre ──
function corazon(g, x, y, s) {
  g.beginPath();
  g.moveTo(x, y + s * 0.9);
  g.bezierCurveTo(x - s * 1.3, y - s * 0.1, x - s * 0.6, y - s * 1.0, x, y - s * 0.35);
  g.bezierCurveTo(x + s * 0.6, y - s * 1.0, x + s * 1.3, y - s * 0.1, x, y + s * 0.9);
  g.fill();
}
function texturaSobre(conSello) {
  const W = 340, H = 230, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = SOBRES.color; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2500; i++) { // grano de papel
    g.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '120,90,60'},0.05)`;
    g.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  g.strokeStyle = 'rgba(90,60,40,0.35)'; g.lineWidth = 2;
  if (conSello) {
    g.beginPath(); g.moveTo(0, 0); g.lineTo(W / 2, H * 0.58); g.lineTo(W, 0); g.stroke();
    g.fillStyle = SOBRES.sello; g.beginPath(); g.arc(W / 2, H * 0.58, 27, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,235,225,0.92)'; corazon(g, W / 2, H * 0.58, 14);
  } else {
    g.strokeRect(14, 14, W - 28, H - 28);
    g.fillStyle = '#6a4f3f'; g.font = 'italic 38px Georgia, serif'; g.textAlign = 'center';
    g.fillText(SOBRES.para, W / 2, H * 0.58);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function texturaBrillo() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), d = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  d.addColorStop(0, 'rgba(255,240,210,1)'); d.addColorStop(0.35, 'rgba(255,225,170,0.4)'); d.addColorStop(1, 'rgba(255,225,170,0)');
  g.fillStyle = d; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ── Crea los sobres y los reparte por toda la nube (llamar tras crear el ramo) ──
export function crearSobres() {
  const grupo = new THREE.Group();
  sobres = []; hitboxes = [];
  const N = CARTAS.length, C = new THREE.Vector3(0, RAMO.centroY, 0);
  let s = RAMO.semilla * 31 + 17;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const papel = new THREE.MeshStandardMaterial({ color: SOBRES.color, roughness: 0.9 });
  const cSello = new THREE.MeshStandardMaterial({ map: texturaSobre(true), roughness: 0.9 });
  const cTexto = new THREE.MeshStandardMaterial({ map: texturaSobre(false), roughness: 0.9 });
  const brillo = texturaBrillo();

  for (let i = 0; i < N; i++) {
    const y = -0.4 + 1.25 * ((i + 0.5) / N) + (rnd() - 0.5) * 0.1;   // repartidos en altura y alrededor
    const r = Math.sqrt(1 - y * y), fi = i * 2.39996 + rnd() * 0.4;
    const x = Math.cos(fi) * r, z = Math.sin(fi) * r;
    const bulto = 1 + RAMO.irregular * (Math.sin(3.1 * x + 1.7) * Math.sin(2.3 * y + 0.4) + 0.6 * Math.sin(2.7 * z + 2.1)) / 1.6;
    const f = SOBRES.profundidad * bulto;
    const pos = C.clone().add(new THREE.Vector3(x * RAMO.radio * RAMO.ancho * f, y * RAMO.radio * RAMO.alto * f, z * RAMO.radio * RAMO.ancho * f));
    const afuera = pos.clone().sub(C).normalize();

    const sobre = new THREE.Group();
    sobre.position.copy(pos);
    sobre.lookAt(pos.clone().add(afuera));
    sobre.rotateZ((rnd() - 0.5) * 0.8);
    sobre.scale.setScalar(SOBRES.tamano);
    sobre.add(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.3, 0.1), papel));
    const frente = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), cSello);
    frente.position.z = 0.052;
    const dorso = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.3), cTexto);
    dorso.position.z = -0.052; dorso.rotation.y = Math.PI;
    sobre.add(frente, dorso);

    const hit = new THREE.Mesh(new THREE.SphereGeometry(2.4, 8, 6), new THREE.MeshBasicMaterial({ visible: false }));
    hit.userData.indice = i;
    sobre.add(hit); hitboxes.push(hit);

    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: brillo, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, opacity: 0 }));
    halo.scale.setScalar(6 / SOBRES.tamano);   // (el grupo ya está escalado)
    halo.position.z = 0.3;
    sobre.add(halo);

    sobre.userData = { afuera, halo, leido: false, fase: rnd() * 6.28, hit };
    sobres.push(sobre);
    grupo.add(sobre);
  }
  return grupo;
}

// ── Panel de la carta (HTML, se crea solo) ──
function crearPanel() {
  const css = document.createElement('style');
  css.textContent = `
  .carta-fondo{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;
    background:rgba(15,8,30,.45);backdrop-filter:blur(3px);opacity:0;pointer-events:none;transition:opacity .6s;z-index:20}
  .carta-fondo.abierta{opacity:1;pointer-events:auto}
  .carta{position:relative;box-sizing:border-box;width:min(440px,88vw);max-height:80vh;overflow:auto;
    padding:36px 30px 26px;background:linear-gradient(#fbf4e6,#f3e7d1);color:#4a3a30;
    font:19px/1.55 Georgia,'Palatino Linotype',serif;border-radius:6px;
    box-shadow:0 20px 60px rgba(0,0,0,.45);transform:translateY(24px) scale(.96) rotate(-1deg);
    transition:transform .7s cubic-bezier(.2,.8,.2,1)}
  .carta-fondo.abierta .carta{transform:none}
  .carta h2{font-weight:normal;font-size:25px;margin:0 0 14px;letter-spacing:.02em}
  .carta p{margin:0;white-space:pre-line}
  .carta img{display:block;max-width:100%;border-radius:4px;margin:0 0 16px}
  .carta .firma{text-align:right;margin-top:18px;font-style:italic}
  .carta button{position:absolute;top:6px;right:12px;background:none;border:0;font-size:28px;cursor:pointer;color:#8a6f5a}
  .carta-info{position:fixed;top:14px;left:0;right:0;text-align:center;color:#ffe9d0;font:14px Georgia,serif;
    letter-spacing:.1em;pointer-events:none;text-shadow:0 0 8px rgba(0,0,0,.5);z-index:10}
  .carta-info small{display:block;margin-top:6px;opacity:0;transition:opacity 1.2s}`;
  document.head.appendChild(css);

  panel = document.createElement('div');
  panel.className = 'carta-fondo';
  panel.innerHTML = '<div class="carta"><button type="button" aria-label="Cerrar">×</button><div class="contenido"></div></div>';
  document.body.appendChild(panel);
  panel.addEventListener('click', e => { if (e.target === panel || e.target.tagName === 'BUTTON') cerrar(); });
  addEventListener('keydown', e => { if (e.key === 'Escape') cerrar(); });

  contador = document.createElement('div');
  contador.className = 'carta-info';
  contador.innerHTML = '<span></span><small></small>';
  document.body.appendChild(contador);
  pista = contador.querySelector('small');
  pista.textContent = TEXTO.pista;
  actualizarContador();
}
const actualizarContador = () => contador.querySelector('span').textContent = TEXTO.contador(leidas);

function mostrar(carta) {
  const cont = panel.querySelector('.contenido');
  cont.replaceChildren();
  if (carta.foto) { const im = document.createElement('img'); im.src = carta.foto; im.alt = ''; cont.appendChild(im); }
  const h = document.createElement('h2'); h.textContent = carta.titulo || '';
  const p = document.createElement('p'); p.textContent = carta.texto || '';
  cont.append(h, p);
  if (carta.firma) { const f = document.createElement('p'); f.className = 'firma'; f.textContent = carta.firma; cont.appendChild(f); }
  panel.classList.add('abierta');
}

// ── Cámara: vuelo hacia el sobre y regreso ──
function volarA(pos, objetivo, siguiente) {
  vuelo = { t: 0, de: camara.position.clone(), deObj: controles.target.clone(), a: pos, aObj: objetivo, siguiente };
}
function abrir(i) {
  const s = sobres[i], mundo = s.getWorldPosition(new THREE.Vector3());
  abierta = i;
  previa = { pos: camara.position.clone(), obj: controles.target.clone() };
  controles.enabled = false;
  estado = 'yendo';
  volarA(mundo.clone().addScaledVector(s.userData.afuera, SOBRES.alejarse).add(new THREE.Vector3(0, 1.2, 0)), mundo, () => {
    estado = 'leyendo';
    mostrar(CARTAS[i]);
  });
}
let previa = null;
function cerrar() {
  if (estado !== 'leyendo') return;
  panel.classList.remove('abierta');
  const s = abierta !== null ? sobres[abierta] : null;
  if (s && !s.userData.leido) { s.userData.leido = true; leidas++; actualizarContador(); }
  abierta = null;
  estado = 'volviendo';
  volarA(previa.pos, previa.obj, () => {
    estado = 'libre';
    controles.enabled = true;
    if (FINAL && !finalMostrado && leidas === CARTAS.length) { // ya leyó todas
      finalMostrado = true;
      estado = 'leyendo'; controles.enabled = false;
      mostrar(FINAL);
    }
  });
}

// ── Toques sobre el ramo ──
function elegido(ev) {
  const r = lienzo.getBoundingClientRect();
  raycaster.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camara);
  for (const h of raycaster.intersectObjects(hitboxes, false)) {
    const s = sobres[h.object.userData.indice], p = s.getWorldPosition(new THREE.Vector3());
    // solo cuenta si el sobre mira hacia la cámara (no los del otro lado de la nube)
    if (s.userData.afuera.dot(camara.position.clone().sub(p).normalize()) > 0.1) return h.object.userData.indice;
  }
  return null;
}
export function iniciarCartas(cam, ctrl, canvas) {
  camara = cam; controles = ctrl; lienzo = canvas;
  crearPanel();
  let inicio = null, ultimoHover = 0;
  canvas.addEventListener('pointerdown', e => inicio = { x: e.clientX, y: e.clientY, t: performance.now() });
  canvas.addEventListener('pointerup', e => {
    if (!inicio || estado !== 'libre' || progresoAparicion() < 1) return;
    const quieto = Math.hypot(e.clientX - inicio.x, e.clientY - inicio.y) < 7 && performance.now() - inicio.t < 600;
    inicio = null;
    if (!quieto) return;
    const i = elegido(e);
    if (i !== null) abrir(i);
  });
  canvas.addEventListener('pointermove', e => {
    const ahora = performance.now();
    if (ahora - ultimoHover < 80 || estado !== 'libre') return;
    ultimoHover = ahora;
    canvas.style.cursor = progresoAparicion() >= 1 && elegido(e) !== null ? 'pointer' : '';
  });
}

// ── Llamar en cada cuadro, antes de controles.update() ──
export function actualizarCartas(dt, tiempo) {
  const listo = progresoAparicion() >= 1;
  const entrada = THREE.MathUtils.smoothstep(progresoAparicion(), 0.85, 1);
  sobres.forEach((s, i) => {
    const u = s.userData;
    u.halo.material.opacity = SOBRES.brillo * entrada * (u.leido ? 0.12 : 0.35 + 0.35 * Math.sin(tiempo * 2 + u.fase));
  });
  if (listo && tiempoPista === null) {
    tiempoPista = tiempo;
    pista.style.opacity = 0.85;
  } else if (tiempoPista !== null && tiempo - tiempoPista > 7) pista.style.opacity = 0;

  if (vuelo) {
    vuelo.t = Math.min(vuelo.t + dt / SOBRES.duracionVuelo, 1);
    const e = ease(vuelo.t);
    camara.position.lerpVectors(vuelo.de, vuelo.a, e);
    controles.target.lerpVectors(vuelo.deObj, vuelo.aObj, e);
    if (vuelo.t >= 1) { const sig = vuelo.siguiente; vuelo = null; sig(); }
  }
}