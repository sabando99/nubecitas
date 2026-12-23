import math
import random
import tkinter as tk
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageTk

class Scene:
    def __init__(self, bg="midnight"):
        self.bg = bg
        self.stem_cfg = None
        self.leaves_cfg = None
        self.petals = []
        self.seeds = []

    def stem(self, height=620, curve=0.35):
        self.stem_cfg = (height, curve)

    def leaves(self, pairs=2, size=210):
        self.leaves_cfg = (pairs, size)

    def petal(self, angle):
        self.petals.append(angle)

    def seed(self, radius, angle_rad):
        self.seeds.append((radius, angle_rad))


class _Renderer:
    def __init__(self, scene, intensity=0, spread=9):
        self.scene = scene
        self.intensity = intensity
        self.spread = spread

    def _draw_petal_poly(self, draw, cx, cy, ang_deg, r_in, length, width, fill, outline=None):
        rad = math.radians(ang_deg)
        ux, uy = math.cos(rad), -math.sin(rad)
        px, py = -uy, ux

        pts_left, pts_right = [], []
        steps = 18
        for i in range(steps + 1):
            t = i / steps
            # Perfil ancho con punta afilada en el extremo
            w = width * math.sin(math.pi * (t ** 0.72)) * (1.0 - 0.15 * t)
            dist = r_in + t * length
            bx, by = cx + ux * dist, cy + uy * dist
            pts_left.append((bx + px * w, by + py * w))
            pts_right.append((bx - px * w, by - py * w))

        poly = pts_left + pts_right[::-1]
        draw.polygon(poly, fill=fill, outline=outline)

    def _draw_leaf(self, draw, x0, y0, side, size, fill, outline, vein_col):
        ang = math.radians(-22 if side > 0 else 202)
        ux, uy = math.cos(ang), math.sin(ang)
        px, py = -uy * side, ux * side

        pts_top, pts_bot = [], []
        steps = 24
        for i in range(steps + 1):
            t = i / steps
            w = (size * 0.25) * math.sin(math.pi * (t ** 0.75))
            bend = math.sin(t * math.pi) * (size * 0.08)
            bx = x0 + ux * (t * size) + px * bend
            by = y0 + uy * (t * size) + py * bend
            pts_top.append((bx + px * w, by + py * w))
            pts_bot.append((bx - px * w, by - py * w))

        draw.polygon(pts_top + pts_bot[::-1], fill=fill, outline=outline)

        # Nervadura central y nervaduras secundarias
        mid_pts = [((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5) for a, b in zip(pts_top, pts_bot)]
        draw.line(mid_pts, fill=vein_col, width=2)
        for idx in range(4, steps - 2, 4):
            draw.line([mid_pts[idx], pts_top[idx + 2]], fill=vein_col, width=1)
            draw.line([mid_pts[idx], pts_bot[idx + 2]], fill=vein_col, width=1)

    def render(self):
        W, H = 900, 960
        cx, cy = W // 2, 390

        # 1. Fondo degradado púrpura/azul medianoche + estrellas
        base = Image.new("RGB", (W, H), (14, 10, 32))
        bdraw = ImageDraw.Draw(base)
        for y in range(H):
            t = y / H
            r = int(12 + 28 * (t ** 1.3))
            g = int(10 + 14 * t)
            b = int(34 + 36 * (t ** 1.1))
            bdraw.line([(0, y), (W, y)], fill=(r, g, b))

        rng = random.Random(42)
        for _ in range(140):
            sx, sy = rng.randint(0, W), rng.randint(0, H)
            br = rng.randint(90, 220)
            sz = 1 if br < 170 else 2
            bdraw.ellipse([sx, sy, sx + sz, sy + sz], fill=(br, br, min(255, br + 25)))

        # Capa de dibujo principal y capa de emisión de luz (para el efecto bloom)
        art = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        glow_src = Image.new("RGB", (W, H), (0, 0, 0))
        adraw = ImageDraw.Draw(art)
        gdraw = ImageDraw.Draw(glow_src)

        # 2. Tallo curvo luminoso
        if self.scene.stem_cfg:
            height, curve = self.scene.stem_cfg
            stem_pts = []
            for i in range(61):
                t = i / 60
                y = cy + t * height
                x = cx + math.sin(t * math.pi) * (curve * 95)
                stem_pts.append((x, y))
            adraw.line(stem_pts, fill=(85, 225, 195, 255), width=11)
            adraw.line(stem_pts, fill=(190, 255, 240, 255), width=4)
            gdraw.line(stem_pts, fill=(70, 220, 190), width=14)

        # 3. Hojas estilo neón cian/turquesa
        if self.scene.leaves_cfg:
            pairs, size = self.scene.leaves_cfg
            for p_idx in range(pairs):
                t_y = 0.44 + p_idx * 0.16
                ly = cy + t_y * 620
                lx = cx + math.sin(t_y * math.pi) * (0.35 * 95)
                scale = 1.0 - p_idx * 0.14
                for side in (-1, 1):
                    self._draw_leaf(
                        adraw, lx, ly, side, size * scale,
                        fill=(32, 130, 135, 165),
                        outline=(150, 255, 245, 255),
                        vein_col=(135, 245, 235, 210)
                    )
                    self._draw_leaf(
                        gdraw, lx, ly, side, size * scale,
                        fill=(25, 110, 115),
                        outline=(130, 255, 245),
                        vein_col=(90, 210, 200)
                    )

        # 4. Pétalos en dos capas (trasera dorada cálida + delantera amarillo brillante)
        for ang in self.scene.petals:
            self._draw_petal_poly(adraw, cx, cy, ang + 5.3, 125, 125, 34, fill=(245, 195, 45, 235), outline=(255, 230, 110, 255))
            self._draw_petal_poly(gdraw, cx, cy, ang + 5.3, 125, 125, 34, fill=(235, 175, 30))

        for ang in self.scene.petals:
            self._draw_petal_poly(adraw, cx, cy, ang, 128, 138, 35, fill=(255, 238, 85, 248), outline=(255, 252, 185, 255))
            self._draw_petal_poly(gdraw, cx, cy, ang, 128, 138, 35, fill=(255, 225, 70))

        # 5. Disco central oscuro con borde luminoso
        R_disc = 152
        adraw.ellipse([cx - R_disc - 4, cy - R_disc - 4, cx + R_disc + 4, cy + R_disc + 4], fill=(255, 210, 75, 255))
        gdraw.ellipse([cx - R_disc - 4, cy - R_disc - 4, cx + R_disc + 4, cy + R_disc + 4], fill=(255, 195, 50))
        adraw.ellipse([cx - R_disc, cy - R_disc, cx + R_disc, cy + R_disc], fill=(24, 12, 4, 255))

        # 6. Semillas en espiral de Fibonacci con degradado de color y tamaño
        max_r = max((r for r, _ in self.scene.seeds), default=1)
        for r, theta in self.scene.seeds:
            t = min(1.0, r / max_r)
            sx = cx + r * math.cos(theta)
            sy = cy + r * math.sin(theta)
            dot_r = 1.6 + 2.6 * (t ** 1.15)
            # Centro marrón oscuro -> anillo exterior dorado luminoso
            cr = int(55 + 195 * (t ** 1.5))
            cg = int(28 + 150 * (t ** 1.7))
            cb = int(8 + 42 * (t ** 2.0))
            adraw.ellipse([sx - dot_r, sy - dot_r, sx + dot_r, sy + dot_r], fill=(cr, cg, cb, 255))
            if t > 0.72:
                gdraw.ellipse([sx - dot_r, sy - dot_r, sx + dot_r, sy + dot_r], fill=(cr, cg, 20))

        # 7. Aplicar efecto Bloom (múltiples radios de desenfoque gaussiano sumados)
        blur_tight = glow_src.filter(ImageFilter.GaussianBlur(radius=max(4, self.spread)))
        blur_wide = glow_src.filter(ImageFilter.GaussianBlur(radius=max(18, self.spread * 3.5)))

        composite = Image.alpha_composite(base.convert("RGBA"), art).convert("RGB")
        composite = ImageChops.add(composite, blur_tight, scale=1.45)
        composite = ImageChops.add(composite, blur_wide, scale=1.8)

        # 8. Textos en esquina superior izquierda estilo hud del video
        tdraw = ImageDraw.Draw(composite)
        tdraw.text((22, 22), f"n = {len(self.scene.seeds)}", fill=(255, 205, 70))
        tdraw.text((22, 42), "θ = 137.5°", fill=(110, 215, 255))

        # Mostrar resultado en ventana
        root = tk.Tk()
        root.title("Procedural Sunflower - light.bloom()")
        root.configure(bg="#0e0a20")
        tk_img = ImageTk.PhotoImage(composite)
        lbl = tk.Label(root, image=tk_img, borderwidth=0)
        lbl.pack()
        root.mainloop()


def glow(scene, a=0, b=9):
    return _Renderer(scene, a, b)