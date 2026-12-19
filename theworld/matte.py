"""Figure and title mattes for THE WORLD cover (BiRefNet, ONNX, CPU).

Needs WORK/cover.png (the square album cover) and WORK/dl/birefnet.onnx
(onnx-community/BiRefNet-ONNX, fp32, MIT). Writes matte_full.png,
matte_low.png (feet detail) and matte_title.png into WORK for build_sky.py.
About 18 s per inference on 4 cores.
"""
import os
import time
import numpy as np
import cv2
import onnxruntime as ort
from common import WORK, DL, COVER_PNG

so = ort.SessionOptions()
so.intra_op_num_threads = 4
# Without these the session runs out of memory on a 16 GB machine.
so.enable_cpu_mem_arena = False
so.enable_mem_pattern = False
so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC
sess = ort.InferenceSession(os.path.join(DL, 'birefnet.onnx'), so, providers=['CPUExecutionProvider'])
INP = sess.get_inputs()[0].name
MEAN = np.array([0.485, 0.456, 0.406], np.float32)
STD = np.array([0.229, 0.224, 0.225], np.float32)

img = cv2.imread(COVER_PNG)[:, :, ::-1].astype(np.float32) / 255.0


def run(crop):
    h, w = crop.shape[:2]
    x = cv2.resize(crop, (1024, 1024), interpolation=cv2.INTER_AREA if h > 1024 else cv2.INTER_CUBIC)
    x = ((x - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
    t = time.time()
    y = sess.run(None, {INP: x})[-1][0, 0]
    print(f'inference {time.time() - t:.1f}s')
    if y.min() < 0 or y.max() > 1:
        y = 1 / (1 + np.exp(-y))
    return cv2.resize(y.astype(np.float32), (w, h), interpolation=cv2.INTER_CUBIC).clip(0, 1)


def save(name, m):
    cv2.imwrite(os.path.join(WORK, name), (m * 255).astype(np.uint8))


# Whole figure, then a high-detail pass on the lower body and feet.
save('matte_full.png', run(img))
x0, y0, x1, y1 = 380, 560, 940, 1120
save('matte_low.png', run(img[y0:y1, x0:x1]))

# Title in two overlapping halves for more resolution, cross-faded over 70 px.
# This pass also catches the head; build_sky.py subtracts the figure from it.
m = np.zeros(img.shape[:2], np.float32)
wsum = np.zeros_like(m)
y0, y1, ramp = 10, 350, 70
for x0, x1 in [(30, 660), (590, 1230)]:
    r = run(img[y0:y1, x0:x1])
    w = np.ones_like(r)
    if x0 > 30:
        w[:, :ramp] = np.linspace(0, 1, ramp)[None]
    if x1 < 1230:
        w[:, -ramp:] = np.linspace(1, 0, ramp)[None]
    m[y0:y1, x0:x1] += r * w
    wsum[y0:y1, x0:x1] += w
save('matte_title.png', np.where(wsum > 0, m / np.maximum(wsum, 1e-6), 0))
