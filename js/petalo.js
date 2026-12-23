import * as THREE from 'three';

// ═════════ PANEL DE CONTROL DEL PÉTALO (mueve estos números) ═════════
export const PETALO = {
  // Forma (el largo del pétalo es 1)
  ancho: 0.55,        // ancho máximo
  base: 0.18,         // ancho en la base (0 = punta, 1 = igual que arriba)
  redondez: 1.16,     // cuánto baja la punta en las esquinas
  muesca: 0.27,       // hendidura central de la punta
  ondas: 0.035,       // irregularidad del borde
  numOndas: 3,        // cantidad de ondas
  // Curvatura
  copa: 2.45,         // los lados suben formando una cuchara
  arco: 3.18,         // el pétalo se dobla a lo largo (negativo = al revés)
  rizo: 0.045,        // arrugas cerca del borde
  // Color
  colorBase: '#c9d6a0',
  colorPetalo: '#f7f5ee',
  colorVena: '#b9bfb0',
  numVenas: 7,
  intensidadVenas: 0.45,
  // Material
  translucidez: -0.25, // luz que atraviesa el pétalo
  rugosidad: 0.75,    // 1 = totalmente mate
  relieve: 0.6        // relieve de las venas
};
// Resolución de la malla (más = más suave y más pesado)
const SEG_X = 32, SEG_Y = 32;
// ═════════════════════════════════════════════════════════════════════

// Uniforme compartido: main.js le pasa la dirección de la luz trasera
export const dirContraluz = { value: new THREE.Vector3(0, 0, -1) };

// ── 1. FORMA: deformamos un plano punto por punto ──
function crearGeometria(p) {
  const geo = new THREE.PlaneGeometry(1, 1, SEG_X, SEG_Y);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  for (let i = 0; i < pos.count; i++) {
    const u = uv.getX(i) * 2 - 1; // -1 borde izquierdo, 1 borde derecho
    const v = uv.getY(i);         //  0 base, 1 punta

    // Ancho: angosto abajo, amplio arriba y algo cerrado en la punta
    const abre = THREE.MathUtils.smoothstep(v, 0, 0.75);
    const cierra = Math.max(0, (v - 0.75) / 0.25);
    const medio = (p.ancho / 2) * (p.base + (1 - p.base) * abre) * (1 - 0.18 * cierra * cierra);

    // Contorno de la punta (solo afecta la parte alta gracias a v^6)
    const borde = -p.redondez * u ** 4
                  - p.muesca * Math.exp(-u * u * 30)
                  + p.ondas * Math.sin(u * Math.PI * p.numOndas + 0.8);

    const x = u * medio;
    const y = v + borde * v ** 6;
    const z = p.copa * u * u * medio
            + p.arco * v * v
            + p.rizo * Math.sin(u * 9 + 1.3) * v ** 3
            + 0.008 * Math.sin(u * p.numVenas * Math.PI) * v; // pliegues
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals(); // recalcula cómo rebota la luz
  return geo;
}

// ── 2. TEXTURAS: dibujadas en un canvas ──
function crearTexturas(p) {
  const W = 256, H = 512;
  const lienzo = () => {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    return [c, c.getContext('2d')];
  };
  const [cColor, color] = lienzo();
  const [cRelieve, relieve] = lienzo();

  // Fondo: verde suave en la base que pasa a marfil (arriba del canvas = punta)
  const g = color.createLinearGradient(0, H, 0, 0);
  g.addColorStop(0, p.colorBase);
  g.addColorStop(0.38, p.colorPetalo);
  g.addColorStop(1, p.colorPetalo);
  color.fillStyle = g;
  color.fillRect(0, 0, W, H);
  relieve.fillStyle = '#808080';
  relieve.fillRect(0, 0, W, H);

  // Venas en abanico, cada una con una ramita
  const trazar = (ctx, estilo, alfa, grosor) => {
    ctx.strokeStyle = estilo;
    ctx.lineCap = 'round';
    for (let i = 0; i < p.numVenas; i++) {
      const t = p.numVenas === 1 ? 0.5 : i / (p.numVenas - 1);
      const fin = W * (0.08 + 0.84 * t);
      const ini = W / 2 + (fin - W / 2) * 0.45;
      ctx.globalAlpha = alfa;
      ctx.lineWidth = grosor;
      ctx.beginPath();
      ctx.moveTo(ini, H);
      ctx.quadraticCurveTo(fin, H * 0.6, fin, H * 0.1);
      ctx.stroke();
      ctx.lineWidth = grosor * 0.5;
      ctx.beginPath();
      ctx.moveTo((ini + 3 * fin) / 4, H * 0.45);
      ctx.quadraticCurveTo(fin + 10, H * 0.3, fin + (i % 2 ? 14 : -14), H * 0.08);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  trazar(color, p.colorVena, p.intensidadVenas, 3);
  trazar(relieve, '#404040', 0.8, 5);

  // Grano fino: evita el aspecto de plástico liso
  for (let i = 0; i < 6000; i++) {
    const tono = Math.random() > 0.5 ? 255 : 120;
    color.fillStyle = `rgba(${tono},${tono},${tono},0.07)`;
    color.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }

  const map = new THREE.CanvasTexture(cColor);
  map.colorSpace = THREE.SRGBColorSpace; // solo la textura de color
  map.anisotropy = 8;
  const bumpMap = new THREE.CanvasTexture(cRelieve);
  return { map, bumpMap };
}

// ── 3. MATERIAL: mate, con brillo aterciopelado y contraluz ──
function crearMaterial(p) {
  const { map, bumpMap } = crearTexturas(p);
  const mat = new THREE.MeshPhysicalMaterial({
    map, bumpMap,
    bumpScale: p.relieve,
    roughness: p.rugosidad,
    sheen: 0.4,
    sheenColor: new THREE.Color('#ffffff'),
    sheenRoughness: 0.6,
    side: THREE.DoubleSide // se ve por ambas caras
  });

  // Añadimos al shader la luz que "traspasa" el pétalo
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uDirLuz = dirContraluz;
    shader.uniforms.uTrans = { value: p.translucidez };
    shader.fragmentShader = 'uniform vec3 uDirLuz;\nuniform float uTrans;\n' +
      shader.fragmentShader.replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        float atras = max(dot(-normal, uDirLuz), 0.0);
        float delgado = mix(0.35, 1.0, vMapUv.y); // la punta es más fina
        totalEmissiveRadiance += diffuseColor.rgb * uTrans * delgado * (0.08 + 0.6 * atras);
      `);
  };
  return mat;
}

// ── Función que usarán los demás módulos ──
export function crearPetalo(p = PETALO) {
  return new THREE.Mesh(crearGeometria(p), crearMaterial(p));
}

// Libera memoria antes de reconstruir
export function destruirPetalo(m) {
  m.geometry.dispose();
  m.material.map.dispose();
  m.material.bumpMap.dispose();
  m.material.dispose();
}