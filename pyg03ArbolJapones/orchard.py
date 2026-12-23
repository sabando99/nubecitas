import math
import random

WIDTH = 100
HEIGHT = 36

# Semilla fija para que las ramas y estrellas no salten en cada frame
_RNG = random.Random(42)

# Estrellas de fondo: (x, y, fase)
_STARS = [
    (_RNG.randint(0, WIDTH - 1), _RNG.randint(0, HEIGHT - 1), _RNG.uniform(0, 6.28))
    for _ in range(95)
]

# Pétalos cayendo / chispas: (x0, y0, vel_y, fase)
_SPARKS = [
    (
        _RNG.uniform(0, WIDTH),
        _RNG.uniform(0, HEIGHT),
        _RNG.uniform(2.0, 5.5),
        _RNG.uniform(0, 6.28),
    )
    for _ in range(55)
]

# Paleta de flores (rosa pálido a blanco brillante)
_FLOWER_COLORS = [
    (255, 182, 200),
    (255, 155, 185),
    (255, 210, 224),
    (242, 130, 165),
    (255, 240, 245),
]
_FLOWER_CHARS = ["X", "x", "*", "+", "o", "#", "v", "@", "="]


class Tree:
    def __init__(self, width=WIDTH, height=HEIGHT):
        self.width = width
        self.height = height
        self.letters = [[" " for _ in range(width)] for _ in range(height)]
        self.rgb = [[(0, 0, 0) for _ in range(width)] for _ in range(height)]
        self.tips = []

    def put(self, x, y, ch, color):
        ix, iy = int(round(x)), int(round(y))
        if 0 <= ix < self.width and 0 <= iy < self.height:
            self.letters[iy][ix] = ch
            self.rgb[iy][ix] = color


def _clamp(v, lo=0.0, hi=1.0):
    return max(lo, min(hi, v))


def growth(t):
    # Crece de 0 a 1 durante los primeros 4 segundos
    return _clamp(t / 4.0)


def breeze(t):
    # Viento suave oscilante
    return math.sin(t * 1.1) * 0.6 + math.sin(t * 2.3) * 0.25


def unfold(stage):
    # Las flores empiezan a abrirse cuando el árbol ya va por el 35%
    return _clamp((stage - 0.35) / 0.65)


def _draw_branch(tree, x, y, angle, length, depth, max_depth, stage, wind, rng):
    if depth <= 0 or length < 1.0:
        tree.tips.append((x, y, depth))
        return

    # Nivel de crecimiento que corresponde a esta rama
    level = (max_depth - depth) / max_depth
    local_prog = _clamp((stage - level * 0.55) / 0.45)
    if local_prog <= 0:
        return

    sway = wind * (1.0 - depth / max_depth) * 0.08
    ang = angle + sway
    steps = max(2, int(length * local_prog * 1.5))

    thickness = max(1, int(depth * 0.7))
    for i in range(steps + 1):
        f = i / max(1, steps)
        px = x + math.sin(ang) * length * local_prog * f
        py = y - math.cos(ang) * length * local_prog * f * 0.55  # compensación vertical

        ch = "|" if abs(math.sin(ang)) < 0.35 else ("/" if math.sin(ang) > 0 else "\\")
        if depth >= max_depth - 1:
            ch = rng.choice(["|", "#", ":", "I"])
        shade = 85 + int((1.0 - depth / max_depth) * 45) + rng.randint(-12, 12)
        color = (shade + 35, int(shade * 0.75), int(shade * 0.65))

        for dx in range(-thickness // 2, thickness // 2 + 1):
            tree.put(px + dx, py, ch, color)

    ex = x + math.sin(ang) * length * local_prog
    ey = y - math.cos(ang) * length * local_prog * 0.55

    if local_prog > 0.75:
        spread1 = rng.uniform(0.32, 0.55)
        spread2 = rng.uniform(0.32, 0.55)
        scale1 = rng.uniform(0.70, 0.82)
        scale2 = rng.uniform(0.70, 0.82)
        _draw_branch(tree, ex, ey, ang - spread1, length * scale1, depth - 1, max_depth, stage, wind, rng)
        _draw_branch(tree, ex, ey, ang + spread2, length * scale2, depth - 1, max_depth, stage, wind, rng)
        if depth >= 3 and rng.random() < 0.55:
            _draw_branch(tree, ex, ey, ang + rng.uniform(-0.15, 0.15), length * 0.72, depth - 1, max_depth, stage, wind, rng)

    if depth <= 2:
        tree.tips.append((ex, ey, depth))


def branches(t, stage, wind):
    tree = Tree(WIDTH, HEIGHT)
    rng = random.Random(100)
    # Tronco central en la base
    _draw_branch(tree, WIDTH / 2, HEIGHT - 1, 0.0, 14.5, 5, 5, stage, wind, rng)
    return tree


def flowers(tree, bloom, wind):
    if bloom <= 0:
        return

    rng = random.Random(2026)
    for tx, ty, _ in tree.tips:
        count = int(34 * bloom)
        rx = 6.5 * (0.4 + 0.6 * bloom)
        ry = 3.2 * (0.4 + 0.6 * bloom)
        for _ in range(count):
            a = rng.uniform(0, 6.283)
            r = math.sqrt(rng.random())
            px = tx + math.cos(a) * rx * r + wind * 0.7
            py = ty + math.sin(a) * ry * r
            ch = rng.choice(_FLOWER_CHARS)
            base_r, base_g, base_b = rng.choice(_FLOWER_COLORS)
            # Leve variación para efecto de brillo en la copa
            jitter = rng.randint(-15, 15)
            color = (
                max(0, min(255, base_r + jitter)),
                max(0, min(255, base_g + jitter)),
                max(0, min(255, base_b + jitter)),
            )
            tree.put(px, py, ch, color)


def sparks(tree, t):
    for x0, y0, vel_y, phase in _SPARKS:
        py = (y0 + t * vel_y) % HEIGHT
        px = (x0 + t * 1.4 + math.sin(t * 1.8 + phase) * 3.0) % WIDTH
        ch = "." if (int(phase * 10) % 3 == 0) else ("*" if (int(phase * 10) % 3 == 1) else "+")
        pulse = 0.7 + 0.3 * math.sin(t * 3.5 + phase)
        color = (int(255 * pulse), int(205 * pulse), int(220 * pulse))
        tree.put(px, py, ch, color)


def twinkle(tree, t):
    for sx, sy, phase in _STARS:
        if tree.letters[sy][sx] == " ":
            brightness = int(95 + 150 * (0.5 + 0.5 * math.sin(t * 2.8 + phase)))
            ch = "." if brightness < 170 else ("+" if brightness < 220 else "*")
            tree.put(sx, sy, ch, (brightness, brightness, min(255, brightness + 15)))