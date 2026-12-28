import os
for key in ("OMP_NUM_THREADS", "OPENBLAS_NUM_THREADS", "MKL_NUM_THREADS"):
    os.environ[key] = "1"
import numpy as np
from sklearn.model_selection import GroupKFold, cross_val_predict
from sklearn.linear_model import Ridge, LinearRegression
from sklearn.dummy import DummyRegressor
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

data = np.load("features.npz")
X, y, g = (data[k] for k in ("X","y","groups"))
assert len(set(g)) == len(y) == len(X)
print(len(y), y.min(), np.median(y), y.max())
def splits(x, age, group, n):
    folds = list(GroupKFold(n, shuffle=True, random_state=42).split(x, age, group))
    for a,b in folds:
        assert not set(group[a]) & set(group[b])
    assert sorted(np.concatenate([b for a,b in folds])) == list(range(len(age)))
    return folds

outer = splits(X,y,g,5)
models = {"Median":DummyRegressor(strategy="median"),
          "Ridge":make_pipeline(StandardScaler(), Ridge(alpha=100)),
          "HGB":HistGradientBoostingRegressor(max_iter=100, learning_rate=.05, random_state=42)}
scores = []
for name,model in models.items():
    for width in ([40] if name=="Median" else [40,45]):
        x = X[:,:width]
        gap = np.full_like(y,np.nan)
        adj = gap.copy()
        for a,b in outer:
            gap[b] = model.fit(x[a],y[a]).predict(x[b])-y[b]
            if name=="HGB" and width==45:
                inner = splits(x[a],y[a],g[a],4)
                oof = cross_val_predict(model,x[a],y[a],cv=inner)
                bias = LinearRegression().fit(y[a,None],oof-y[a])
                adj[b] = gap[b]-bias.predict(y[b,None])
        assert np.isfinite(gap).all()
        scores.append((name,width,np.abs(gap).mean(),np.sqrt(np.mean(gap**2))))
with open("metrics.csv","w") as f:
    print("model,features,MAE,RMSE",file=f)
    for m,w,mae,rmse in scores:
        print(f"{m},{0 if m=='Median' else w},{mae:.3f},{rmse:.3f}",file=f)
assert np.isfinite(adj).all()
fig,axes=plt.subplots(1,2,figsize=(10,4),sharey=True,layout="constrained")
for ax,v,label,c in zip(axes,[gap,adj],["Raw","Age-adjusted"],["#275490","#007c68"]):
    r=np.corrcoef(y,v)[0,1]
    print(label,r)
    ax.scatter(y,v,s=15,alpha=.55,color=c,edgecolors="none")
    ax.axhline(0,color="gray",ls="--")
    ax.set(title=f"{label} gap   |   r = {r:.3f}",xlabel="Age (years)")
axes[0].set_ylabel("Gap (years)")
fig.savefig("gap.png",dpi=155)
