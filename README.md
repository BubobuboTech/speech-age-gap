# Speech Age Gap｜音声から年齢を推定する

同じ英文を読む300人の録音で、声のスペクトルを表す特徴量（MFCC）にピッチや発話時間を加えると、年齢予測の誤差はどれだけ変わるでしょうか。

今回の標本では、5つの特徴を加えると平均絶対誤差（MAE）が **Ridge回帰で0.421年、勾配ブースティングで0.451年** 小さくなりました。

## 比較結果

| モデル | 入力 | MAE（年） | RMSE（年） |
| --- | --- | ---: | ---: |
| 学習データの年齢中央値 | 音声なし | 11.033 | 16.141 |
| Ridge回帰 | MFCC | 10.935 | 14.401 |
| Ridge回帰 | MFCC＋5特徴 | **10.514** | 13.921 |
| 勾配ブースティング（HGB） | MFCC | 11.147 | 14.165 |
| HGB | MFCC＋5特徴 | 10.696 | **13.886** |

どちらの指標も小さいほど高精度です。MFCCだけを使ったHGBは、中央値を返す方法よりMAEが大きい一方、大きな誤差を重く評価する二乗平均平方根誤差（RMSE）では約2年改善しました。

## 年齢によって予測のずれはどう変わるか

**Speech Age Gap（SAG）＝ 推定年齢 − 暦年齢** と定義します。正の値は実年齢より高く予測したことを表します。

![45特徴のHGBによる年齢と予測誤差の散布図。補正前は右下がりで、補正後は傾きが小さくなる](gap.png)

45特徴のHGBでは、暦年齢とSAGの相関係数が補正前の **−0.833** から補正後の **+0.073** に変わりました。各点は話者1人です。

補正には、外側の学習データをさらに4分割して得た各話者を学習から除外したときの予測値を使いました。暦年齢からSAGを予測する直線を当てはめ、テスト話者のSAGから同年齢で期待されるずれを引きます。補正には本人の暦年齢を使うため、上の精度表には補正前の予測だけを使っています。

## 実験条件

- **対象**　Speech Accent Archiveから1話者1録音を抽出。18〜86歳の300人で、年齢中央値は27歳です。抽出と分割の乱数シードは42です。
- **基本の40特徴**　モノラル16 kHzに変換し、前後の無音を除去。最大RMSから30 dB以内のフレームで、MFCC 20係数の平均と標準偏差を求めます。
- **追加の5特徴**　YINで推定した基本周波数の10、50、90パーセンタイル、音量の閾値以下のフレーム割合、前後の無音を除いた録音時間です。
- **評価**　全モデルで同じ話者単位の5分割交差検証を使い、各話者が一度だけテスト側に入るようにしました。Ridgeの標準化は各分割の学習データだけで行います。

[音声時計の原論文](https://doi.org/10.1126/sciadv.aef9864)を参考に、別の公開データで行った比較実験です。5特徴をまとめて追加したため、ピッチ単独の効果は分かりません。また、同じ英文を読む課題での結果を自然会話に一般化できるかは未検証です。この実験から個人の老化速度や健康状態は評価できません。

## 再現手順

[依存パッケージ](requirements.txt)を導入し、約907 MBのZIPから[特徴量を抽出](extract.py)して[モデルを評価](evaluate.py)します。下記の利用条件を確認してから実行してください。

Windows、Python 3.12.10、uv で検証。このフォルダから以下を実行する。初回の特徴抽出には数分かかる。取得済みの場合はダウンロードを省略できる。

~~~powershell
uv venv --python 3.12
uv pip install -r requirements.txt
curl.exe -fLsS https://www.kaggle.com/api/v1/datasets/download/rtatman/speech-accent-archive -o archive.zip
Get-FileHash archive.zip
.venv/Scripts/python.exe extract.py archive.zip
.venv/Scripts/python.exe evaluate.py
~~~

## データと出力ファイル

- 入力は George Mason University の [Speech Accent Archive](https://accent.gmu.edu/) の [Kaggle 配布版](https://www.kaggle.com/datasets/rtatman/speech-accent-archive)。原配布元の[利用条件](https://accent.gmu.edu/download/)は CC BY-NC-SA 4.0。用途に応じて配布元の条件を確認する。
- 実験時の ZIP の SHA-256 は DEF9BB1F16B996E67D3CE9A0A1760AD54664A2A377BF721E750DB49DD189F840。ZIP の内容や CSV 行順が変わると抽出対象も変わりうる。
- ZIP は展開不要。features.npz は年齢と話者 ID を含むローカル中間ファイル。音声と中間ファイルは配布対象外。
- 評価だけ再実行する場合は最後のコマンドのみ。[metrics.csv](metrics.csv) が精度、[gap.png](gap.png) が HGB 45特徴の補正前後の散布図。

## ブラウザで試す

**[公開サイトで試す](https://bubobubotech.github.io/speech-age-gap/)**

手元で動かす場合は、[docs/index.html](docs/index.html) をローカルで開くか、リポジトリ直下で `python -m http.server 18765 --bind 127.0.0.1 --directory docs` を実行して `http://127.0.0.1:18765/` にアクセスします。公開サイトは main の /docs から配信しています。

「日本語・英語」を切り替えて、同じ人が両方の言語で話したときの推定年齢と差を比べられます。各言語の最新の結果をページ内だけに保持し、再読み込みすると消えます。モデルは英語の朗読だけで学習しているため、日本語での精度は未評価です。差には言語のほか、文に含まれる音、読み方、録音ごとのばらつきも含まれます。

録音または音声ファイルの冒頭30秒までを端末内で処理します。短い読み上げのため、発話時間を含めず、40特徴のRidgeを300人全員で学習しました。英語の例文は Speech Accent Archive の課題の抜粋、日本語の例文はその内容に合わせた独自の訳です。学習済み係数と例文は [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) で扱います。短い音声での精度は未評価です。無音は除外しますが、音楽や雑音も推定されることがあります。

特徴量抽出後に `python export_demo.py features.npz` でモデルを再生成できます。`python check_demo.py features.npz` は Node.js を使い、16 kHz の合成信号で Python 版との推定値の差が0.01歳未満か確認します。
