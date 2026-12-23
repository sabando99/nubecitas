import * as THREE from 'three';

// ═════════ PANEL DE CONTROL DEL VIENTO ═════════
export const VIENTO = {
  activo: true,
  fuerza: 0.5,       // cuánto se mueve la nube (2 = temporal)
  velocidad: 0.2     // rapidez del vaivén
};
// ═══════════════════════════════════════════════

// ═════════ ANIMACIÓN DE ENTRADA ═════════
export const INTRO = {
  activa: true,
  duracion: 8,            // segundos que tarda en crecer todo el ramo
  camara: true,           // la cámara empieza cerca y se aleja girando
  distanciaInicial: 55
};
// ═══════════════════════════════════════

// Valores compartidos con el shader (se actualizan cada cuadro)
const U = { uTiempo: { value: 0 }, uAmp: { value: 1 }, uAparicion: { value: 0 } };
let reloj = 0, tAparicion = 0;
export const repetirAparicion = () => tAparicion = 0;
export const progresoAparicion = () => U.uAparicion.value;
export function actualizarViento(dt) {
  reloj += dt * VIENTO.velocidad;
  U.uTiempo.value = reloj;
  U.uAmp.value = VIENTO.activo ? VIENTO.fuerza : 0;
  tAparicion += dt;
  U.uAparicion.value = INTRO.activa ? Math.min(tAparicion / INTRO.duracion, 1) : 1;
}

// Se añade al principio del shader de vértices
const DECLARAR = `
uniform float uTiempo;
uniform float uAmp;
uniform float uAparicion;
// 0 = todavía no ha crecido, 1 = completo. q = distancia a la base (0 a 1)
float crece(float q, float retraso) {
  float x = clamp((uAparicion * 1.3 - q * 0.85 - retraso) / 0.3, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}
vec3 vientoDesp(vec3 p, vec3 o, float inst) {
  if (uAmp == 0.0) return vec3(0.0);
  // cuanto más lejos de la base del ramo, más se mueve
  float f = clamp(length(p) / 30.0, 0.0, 1.0);
  f = f * f;
  float t = uTiempo;
  float racha = 0.75 + 0.25 * sin(t * 0.35);          // ráfagas lentas
  vec3 v = vec3(
    sin(t * 0.9 + p.x * 0.11 + p.y * 0.08),
    0.35 * sin(t * 1.3 + p.z * 0.13 + p.x * 0.05),
    sin(t * 0.7 + p.z * 0.10 + p.y * 0.09 + 1.7)) * (2.2 * racha);
  // temblor propio de cada flor
  v += inst * vec3(
    sin(t * 3.1 + o.x * 2.3 + o.y * 1.7),
    sin(t * 2.7 + o.y * 3.1 + o.z * 1.3),
    sin(t * 3.5 + o.z * 2.9 + o.x * 1.1)) * 0.18;
  return v * f * uAmp;
}
`;
// Reemplaza el cálculo final de la posición del vértice
const POSICION = `
vec4 mvPosition = vec4( transformed, 1.0 );
float esInst = 0.0;
vec3 origen = vec3( 0.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
  esInst = 1.0;
  origen = instanceMatrix[3].xyz;
  // la flor aparece después de su rama y "rebota" un poquito al abrirse
  float qo = clamp( length( origen ) / 42.0, 0.0, 1.0 );
  float cf = crece( qo, 0.10 );
  cf *= 1.0 + 0.15 * sin( 3.14159 * cf );
  mvPosition.xyz = origen * crece( qo, 0.0 ) + ( mvPosition.xyz - origen ) * cf;
#else
  // tallos y hojas crecen desde la base hacia las puntas
  mvPosition.xyz *= crece( clamp( length( mvPosition.xyz ) / 42.0, 0.0, 1.0 ), 0.0 );
#endif
mvPosition.xyz += vientoDesp( mvPosition.xyz, origen, esInst );
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

// Añade el viento a todos los materiales de un objeto (sin perder lo que ya tuvieran)
export function aplicarViento(objeto) {
  objeto.traverse(o => {
    const m = o.material;
    if (!o.isMesh || !m || m.userData.viento) return;
    m.userData.viento = true;
    const previo = m.onBeforeCompile;
    m.onBeforeCompile = (shader, renderer) => {
      previo.call(m, shader, renderer);
      shader.uniforms.uTiempo = U.uTiempo;
      shader.uniforms.uAmp = U.uAmp;
      shader.uniforms.uAparicion = U.uAparicion;
      shader.vertexShader = DECLARAR + shader.vertexShader.replace('#include <project_vertex>', POSICION);
    };
    m.customProgramCacheKey = () => 'viento-' + m.type;
  });
}