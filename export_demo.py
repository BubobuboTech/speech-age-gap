"""Export only the MFCC filter bank and fitted Ridge parameters."""
import json
import sys
from pathlib import Path

import librosa
import numpy as np
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler

with np.load(sys.argv[1]) as data:
    x, y = data["X"][:, :40], data["y"]
    assert x.shape == (300, 40) and len(set(data["groups"])) == len(y) == 300
scale = StandardScaler().fit(x)
model = Ridge(alpha=100).fit(scale.transform(x), y)
weights = model.coef_ / scale.scale_
filters = []
for row in librosa.filters.mel(sr=16000, n_fft=1024):
    indices = np.flatnonzero(row)
    filters.append([int(indices[0]), row[indices].tolist()])
params = dict(bias=model.intercept_ - weights @ scale.mean_,
              weights=weights.tolist(), filters=filters)
Path(__file__).with_name("docs").joinpath("model.js").write_text(
    "const model = " + json.dumps(params, allow_nan=False) + ";\n", encoding="utf8")
