import numpy as np 
from bloom import Scene, glow 

ANGLE = np.pi * (3 - 5 ** 0.5)

sun = Scene(bg="midnight")
sun.stem(height=620, curve=.35)
sun.leaves(pairs=2, size=310)

for k in range(84):
    sun.petal(k*360/34)

for i in range(1400):
    sun.seed(3.9 * np.sqrt(i),i*ANGLE)

glow(sun, 0,9).render()