"""Compare the browser estimator with extract.py on synthetic audio (requires Node)."""
import io
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from sklearn.linear_model import Ridge
from sklearn.preprocessing import StandardScaler
from extract import features

with np.load(sys.argv[1]) as data:
    x = data["X"][:, :40]
    scale = StandardScaler().fit(x)
    ridge = Ridge(alpha=100).fit(scale.transform(x), data["y"])
js = "\n".join((Path("docs") / name).read_text(encoding="utf-8-sig")
               for name in ("model.js", "features.js"))
js += "\nconsole.log(estimate(new Float32Array(require('fs').readFileSync(0).buffer)))"
t = np.arange(64000) / 16000
signal = np.sin(2*np.pi*(165*t+8*t*t))*.25 + np.random.default_rng(4).normal(0,.01,len(t))
samples = np.pad(signal, (8000, 4000)).astype("<f4")
audio = io.BytesIO()
sf.write(audio, samples, 16000, format="WAV", subtype="FLOAT")
ref = ridge.predict(scale.transform(features(audio.getvalue())[None,:40]))[0]
actual = float(subprocess.check_output(["node", "-e", js], input=samples.tobytes()))
print(ref, actual)
assert abs(ref-actual) < .01
