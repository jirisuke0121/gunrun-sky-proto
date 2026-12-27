# 書き出した人物の色の絵：体の外の透明な所を、いちばん近い体の色で埋める（埋めないと、体の縁に黒い線が出る）。 python3 dilate.py <書き出したフォルダ>
import cv2, numpy as np, glob, os, sys, shutil
from scipy import ndimage
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'bodies'); src = sys.argv[1]; os.makedirs(here, exist_ok=True)
for f in glob.glob(src + '/*.png'):
    if os.path.basename(f).startswith('hero'): continue
    m = cv2.imread(f, -1); a = ndimage.binary_erosion(m[..., 3] > 250, iterations=2); i = ndimage.distance_transform_edt(~a, return_distances=False, return_indices=True); cv2.imwrite(os.path.join(here, os.path.basename(f)[:-4] + '.jpg'), m[..., :3][i[0], i[1]], [1, 92])
shutil.copy(src + '/bodies.json', here)
