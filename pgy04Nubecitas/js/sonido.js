import { VIENTO } from './viento.js';

// ═════════ PANEL DE CONTROL DEL SONIDO ═════════
export const SONIDO = {
  musica: 'audio/musica.mp3',  // tu canción (si el archivo no existe, se omite sin problema)
  volumenMusica: 0.2,
  viento: true,                // sonido del viento, sigue a la fuerza del viento visual
  volumenViento: 0.05,
  campanitas: false,            // notas suaves al azar
  volumenCampanitas: 0.01,
  iniciarAlTocar: true         // el primer toque o clic en la pantalla enciende el sonido
};
// Notas de las campanitas: escala pentatónica (suena bien en cualquier orden)
const NOTAS = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
// ═══════════════════════════════════════════════

let ctx, maestro, ventoGain, campGain, musica, boton, temporizador;
let sonando = false, empezado = false;

function crearAudio() {
  ctx = new AudioContext();
  maestro = ctx.createGain();
  maestro.connect(ctx.destination);

  // Viento: ruido grave filtrado, con un vaivén lento en el filtro
  const largo = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, largo, ctx.sampleRate), d = buf.getChannelData(0);
  let ult = 0;
  for (let i = 0; i < largo; i++) { ult = (ult + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = ult * 3.5; }
  const fuente = ctx.createBufferSource();
  fuente.buffer = buf; fuente.loop = true;
  const filtro = ctx.createBiquadFilter();
  filtro.type = 'lowpass'; filtro.frequency.value = 700; filtro.Q.value = 0.7;
  const lfo = ctx.createOscillator(), lfoG = ctx.createGain();
  lfo.frequency.value = 0.12; lfoG.gain.value = 350;
  lfo.connect(lfoG).connect(filtro.frequency);
  ventoGain = ctx.createGain(); ventoGain.gain.value = 0;
  fuente.connect(filtro).connect(ventoGain).connect(maestro);
  fuente.start(); lfo.start();

  // Campanitas con un eco suave
  campGain = ctx.createGain();
  const eco = ctx.createDelay(1.5), retro = ctx.createGain();
  eco.delayTime.value = 0.45; retro.gain.value = 0.4;
  campGain.connect(maestro); campGain.connect(eco);
  eco.connect(retro).connect(eco); eco.connect(maestro);

  musica = new Audio(SONIDO.musica);
  musica.loop = true;
  musica.addEventListener('error', () =>
    console.warn(`No encontré ${SONIDO.musica}. Pon tu canción en esa ruta o cambia SONIDO.musica.`));
}

function campanita() {
  if (!sonando || !SONIDO.campanitas) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
  o.type = 'sine';
  o.frequency.value = NOTAS[Math.floor(Math.random() * NOTAS.length)];
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 3);
  o.connect(g).connect(campGain);
  o.start(t); o.stop(t + 3.2);
}
function bucle() {
  campanita();
  temporizador = setTimeout(bucle, 1800 + Math.random() * 4200);
}

export function aplicarVolumenes() {
  if (!ctx) return;
  musica.volume = SONIDO.volumenMusica;
  campGain.gain.value = SONIDO.volumenCampanitas;
}

function encender() {
  if (!ctx) crearAudio();
  ctx.resume();
  sonando = true;
  aplicarVolumenes();
  musica.play().catch(() => {});
  clearTimeout(temporizador);
  bucle();
  etiqueta();
}
function apagar() {
  sonando = false;
  clearTimeout(temporizador);
  musica?.pause();
  ctx?.suspend();
  etiqueta();
}
const etiqueta = () => boton.textContent = sonando ? '♪ Sonido: sí' : '♪ Sonido: no';

// Llamar una vez al arrancar, con el botón de la página
export function iniciarSonido(el) {
  if (!el) { // si el index.html no trae el botón, lo creamos aquí
    el = document.createElement('button');
    el.type = 'button';
    el.style.cssText = 'position:fixed;bottom:12px;left:12px;padding:8px 14px;cursor:pointer;' +
      'color:#ffe9d0;background:rgba(20,10,40,.35);border:1px solid rgba(255,233,208,.45);' +
      'border-radius:20px;font:14px Georgia,serif;letter-spacing:.05em;';
    document.body.appendChild(el);
  }
  boton = el;
  etiqueta();
  boton.addEventListener('click', e => {
    e.stopPropagation(); // este clic no cuenta como "primer toque"
    empezado = true;
    sonando ? apagar() : encender();
  });
  // Los navegadores exigen un gesto del usuario: el primer clic o toque enciende todo
  addEventListener('click', () => {
    if (!empezado && SONIDO.iniciarAlTocar) { empezado = true; encender(); }
  }, { once: true });
}

// Llamar en cada cuadro: el viento suena según la fuerza del viento visual
export function actualizarSonido() {
  if (!sonando) return;
  const fuerza = VIENTO.activo ? Math.min(VIENTO.fuerza, 2) : 0.3;
  ventoGain.gain.setTargetAtTime(SONIDO.viento ? SONIDO.volumenViento * fuerza : 0, ctx.currentTime, 0.4);
}