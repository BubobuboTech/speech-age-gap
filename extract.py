import os
for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[key] = "1"
import io, csv, zipfile, sys
import numpy as np
import soundfile as sf
import librosa


def features(data):
    x, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=True)
    y = librosa.resample(x.mean(axis=1), orig_sr=sr, target_sr=16000)
    y = librosa.effects.trim(y, top_db=35)[0]
    kw = dict(frame_length=1024, hop_length=320)
    rms = librosa.feature.rms(y=y, **kw)[0]
    active = rms > rms.max() * 10**(-30/20)
    m = librosa.feature.mfcc(y=y, sr=16000, n_mfcc=20, n_fft=1024, hop_length=320)[:, active]
    f = librosa.yin(y, sr=16000, fmin=65, fmax=400, **kw)[active]
    return np.r_[m.mean(1), m.std(1), np.percentile(f, [10,50,90]),
                 1-active.mean(), len(y)/16000]

if __name__ == "__main__":
    with zipfile.ZipFile(sys.argv[1]) as z:
        rows = csv.DictReader(io.TextIOWrapper(z.open("speakers_all.csv"), encoding="utf-8-sig"))
        names = set(z.namelist())
        pool = {}
        for r in rows:
            path = "recordings/recordings/" + r["filename"] + ".mp3"
            if path in names and float(r["age"]) >= 18 and r["speakerid"]:
                pool.setdefault(r["speakerid"], (path, float(r["age"])))
        selected = np.random.default_rng(42).choice(list(pool), 300, replace=False)
        assert len({pool[k][0] for k in selected}) == len(selected)
        X, y = [], []
        for k in selected:
            path, age = pool[k]
            X.append(features(z.read(path)))
            y.append(age)
            if len(y)%50 == 0:
                print(len(y), flush=True)
        assert np.isfinite(X).all()
        np.savez("features.npz", X=X, y=y, groups=selected)
