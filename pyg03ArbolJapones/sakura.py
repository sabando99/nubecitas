import sys
import time
from orchard import growth, breeze
from orchard import branches, unfold
from orchard import flowers, sparks
from orchard import twinkle

FPS = 60
SECONDS = 20


def spring(t):
    stage = growth(t)
    wind = breeze(t)
    tree = branches(t, stage, wind)
    bloom = unfold(stage)
    flowers(tree, bloom, wind)
    sparks(tree, t)
    twinkle(tree, t)
    return tree.letters, tree.rgb


def render(letters, rgb):
    lines = []
    for row_ch, row_col in zip(letters, rgb):
        parts = []
        last_color = None
        for ch, col in zip(row_ch, row_col):
            if ch == " ":
                parts.append(" ")
            else:
                if col != last_color:
                    parts.append(f"\x1b[38;2;{col[0]};{col[1]};{col[2]}m")
                    last_color = col
                parts.append(ch)
        parts.append("\x1b[0m")
        lines.append("".join(parts))
    return "\x1b[H" + "\n".join(lines)


if __name__ == "__main__":
    # Limpia pantalla y oculta el cursor
    sys.stdout.write("\x1b[2J\x1b[?25l")
    sys.stdout.flush()
    frame_delay = 1.0 / FPS
    start = time.perf_counter()

    try:
        while True:
            t = time.perf_counter() - start
            if t > SECONDS:
                start = time.perf_counter()
                t = 0.0
            letters, rgb = spring(t)
            sys.stdout.write(render(letters, rgb))
            sys.stdout.flush()
            time.sleep(frame_delay)
    except KeyboardInterrupt:
        pass
    finally:
        # Restaura el cursor y colores al salir con Ctrl+C
        sys.stdout.write("\x1b[0m\x1b[?25h\n")
        sys.stdout.flush()