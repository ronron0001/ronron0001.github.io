/* English presentation strings shared by the physics simulators. Numerical kernels are unchanged. */
(function (root) {
  'use strict';
  const catalog = {
  "∞（長周期のうなりなし）": "∞ (no long-period beat)",
  "青：炭素、橙：ホウ素、赤：窒素。": "Blue: carbon; orange: boron; red: nitrogen.",
  "青：下層の炭素、赤：上層の炭素。": "Blue: lower-layer carbon; red: upper-layer carbon.",
  "バンド {0}": "Band {0}",
  "{0}の色": "Color of {0}",
  "θ={0}°のバンドを表示しています。ドラッグで回転できます。": "Showing bands at θ={0}°. Drag to rotate.",
  "BM計算には0.5°〜5°の小さなねじれ角を選んでください。": "Choose a small twist angle between 0.5° and 5° for the BM calculation.",
  "本": " bands",
  "パラメータを変更しました。「3Dバンドを計算」で描き直してください。": "Parameters changed. Click “Calculate 3D bands” to update the plot.",
  "ドラッグを離すと再計算します。": "Release the slider to recalculate.",
  "値を調整中。「3Dバンドを計算」で反映します。": "Adjusting parameters. Click “Calculate 3D bands” to apply.",
  "入力した値を確定すると反映されます。": "Finish editing the value to apply it.",
  "磁束 α = Φ / Φ₀": "Flux α = Φ / Φ₀",
  "kᵧ a（kₓ = 0 の断面）": "kᵧ a (cut at kₓ = 0)",
  "計算完了：Q={0}、既約分数{1}個、tᵧ/tₓ={2}。縦の線分が各サブバンドの許容エネルギーです。": "Complete: Q={0}, {1} reduced fractions, tᵧ/tₓ={2}. Vertical segments show each subband's allowed energies.",
  "計算完了：α={0}/{1}、磁気単位胞は{2}サイト、{3}本のバンド（接する場合もあります）。tᵧ/tₓ={4}。": "Complete: α={0}/{1}, {2} sites per magnetic cell, {3} bands (some may touch). tᵧ/tₓ={4}.",
  "{0}：{1}〜{2}{3}を入力してください。": "{0}: enter a value between {1} and {2}{3}.",
  "停止しました。最後に完了した結果を表示しています。": "Stopped. The last completed result is still displayed.",
  "計算を開始します…": "Starting calculation…",
  "計算を開始できませんでした。ページを再読み込みしてください。": "Could not start the calculation. Please reload the page.",
  "クラスターあり": "With clusters",
  "クラスターなし": "Without clusters",
  "{0} は{1}〜{2}の{3}にしてください。": "{0}: enter a {3} between {1} and {2}.",
  "クラスター更新・比較はJ > 0、T > 0で利用できます。それ以外は「クラスターなし」を選んでください。": "Cluster updates and comparisons require J > 0 and T > 0. Otherwise choose “Without clusters.”",
  "グラフのライブラリを読み込めませんでした。ネット接続を確認して再読み込みしてください。": "Could not load the plotting library. Check your connection and reload.",
  "停止しました。": "Stopped.",
  "{0} m（符号付き）": "{0} m (signed)",
  "熱化後の更新回数（実時間ではありません）": "Updates after thermalization (not physical time)",
  "1スピン当たりの磁化": "Magnetization per spin",
  "{0}（更新{1}回）／{2}": "{0} ({1} updates) / {2}",
  "停止しました。計算済みの温度の結果を残しています。": "Stopped. Results at completed temperatures are retained.",
  "温度点数は2001以下にしてください。": "Use at most 2,001 temperature points.",
  "⟨|mₛ|⟩（交代磁化）": "⟨|mₛ|⟩ (staggered magnetization)",
  "自発磁化の厳密解（無限系）": "Exact spontaneous magnetization (infinite system)",
  "温度 T（kB = 1）": "Temperature T (kB = 1)",
  "1スピン当たりの比熱 c / kB": "Heat capacity per spin c / kB",
  "温度 {0}/{1}（T = {2}）／{3}：熱化中": "Temperature {0}/{1} (T = {2}) / {3}: thermalizing",
  "温度 {0}/{1}（T = {2}）／{3}：Bin {4}/{5}": "Temperature {0}/{1} (T = {2}) / {3}: bin {4}/{5}",
  "完了：{0}温度点、各温度・各方式で{1}サンプル。": "Complete: {0} temperatures, {1} samples per temperature and method.",
  "局所＋Wolff": "Local + Wolff",
  "局所更新": "Local updates",
  "グラフを読み込めませんでした。ネット接続を確認して再読み込みしてください。": "Could not load the plots. Check your connection and reload.",
  "BKT ≈ 0.893（参考）": "BKT ≈ 0.893 (reference)",
  "{0}倍": "{0}×",
  "角度差がπに近い辺があり、その周辺の渦判定は敏感です。": "Some bond-angle differences are close to π; nearby winding assignments are sensitive.",
  "現在 T/J={0} / N={1}": "Current T/J={0} / N={1}",
  "r⁻¹/⁴（傾きの目安）": "r⁻¹/⁴ (slope guide)",
  "熱化後の平均：{0}配置。": "Average after thermalization: {0} configurations. ",
  "0以下の{0}点は対数軸では表示できません。負の推定値は有限回の測定による揺らぎでも生じます。「線形」で値を確認できます。": "{0} nonpositive points cannot be shown on log axes. Negative estimates can arise from finite-sampling fluctuations. Choose “Linear” to inspect them.",
  "停止しました。配置と計測結果を保持しています。": "Stopped. The configuration and measurements are retained.",
  "T=0では「局所更新」を選んでください。BKTの観察には正の温度を使います。": "Choose “Local updates” at T=0. Use positive temperature to study BKT behavior.",
  "先に「新しく開始」で配置を作ってください。": "Click “Start new” to create a configuration first.",
  "NやJの変更には「新しく開始」を使ってください。": "Changing N or J requires “Start new.”",
  "渦 N₊": "Vortices N₊",
  "反渦 N₋": "Antivortices N₋",
  "更新回数（実時間ではありません）": "Updates (not physical time)",
  "個数": "Count",
  "距離 r（格子間隔）": "Separation r (lattice spacings)",
  "{0}：T/J={1}、N={2}、{3}、更新{4}回。": "{0}: T/J={1}, N={2}, {3}, {4} updates.",
  "停止しました。計算済みの温度の結果を保持しています。": "Stopped. Results at completed temperatures are retained.",
  "ヘリシティ率 Υ / J": "Helicity modulus Υ / J",
  "渦密度 ⟨(N₊ + N₋) / N²⟩": "Vortex density ⟨(N₊ + N₋) / N²⟩",
  "⟨|m|⟩（有限サイズ）": "⟨|m|⟩ (finite size)",
  "温度点数は501以下にしてください。": "Use at most 501 temperature points.",
  "重ね描きは4回までです。「前の結果を残す」を外して再計算してください。": "At most four runs can be overlaid. Uncheck “Keep previous results” and recalculate.",
  "2T / (πJ)：普遍的ジャンプの目安": "2T / (πJ): universal-jump guide",
  "{0}、J={1}、初期配置={2}、熱化{3}回/温度、測定間隔{4}回、{5}点×{6} Bin。": "{0}, J={1}, initial state: {2}, {3} thermalization updates/temperature, measurement interval: {4} updates, {5} samples × {6} bins.",
  "{0}：温度{1}/{2}（T/J={3}）熱化中": "{0}: temperature {1}/{2} (T/J={3}), thermalizing",
  "{0}：温度{1}/{2}、Bin {3}/{4}": "{0}: temperature {1}/{2}, bin {3}/{4}",
  "完了：{0}、{1}温度点、各温度{2}サンプル。": "Complete: {0}, {1} temperatures, {2} samples per temperature.",
  "熱化後の測定が始まってから保存してください。": "Wait until measurements after thermalization have begun before saving.",
  "保存は3本までです。「保存曲線を消す」で消去できます。": "You can save up to three curves. Use “Clear saved curves” to remove them.",
  "保存 T/J={0} / N={1} / {2} / {3}配置": "Saved T/J={0} / N={1} / {2} / {3} configurations",
  "温度を設定しました。「新しく開始」または「配置を保って再開」で適用します。": "Temperature selected. Apply it with “Start new” or “Resume from this configuration.”",
  "適用不可": "Not applicable",
  "|U|/t={0}、n={1}。零温度のギャップ Δ(0)/t={2}、化学ポテンシャル μ(0)/t={3}。": "|U|/t={0}, n={1}. Zero-temperature gap Δ(0)/t={2}, chemical potential μ(0)/t={3}.",
  "半充填 n=1：このHubbard模型には擬スピンSU(2)対称性があり、無限系の有限温度BKT転移はありません（T_BKT=0）。下の位相だけの近似は適用せず、温度の交点を報告しません。": "Half filling n=1: this Hubbard model has pseudospin SU(2) symmetry and no finite-temperature BKT transition in the infinite system (T_BKT=0). The phase-only approximations below do not apply, so no temperature crossings are reported.",
  "半充填に近いため、電荷秩序との競合を無視した位相だけの近似の誤差が大きくなります。": "Near half filling, a phase-only approximation neglecting competing charge order becomes less reliable.",
  "小さいエネルギースケールを捉えるため、運動量の分割数Mを増やして計算してください。": "Increase the momentum mesh M to resolve small energy scales.",
  "Δ / t（BCS平均場）": "Δ / t (BCS mean field)",
  "ギャップ Δ / t": "Gap Δ / t",
  "J_BCS / t（渦の繰り込み前）": "J_BCS / t (before vortex renormalization)",
  "2T / π（NK条件）": "2T / π (NK condition)",
  "T / 0.893（XY写像）": "T / 0.893 (XY mapping)",
  "位相剛性 J_BCS / t": "Phase stiffness J_BCS / t",
  "計算完了。温度はtを単位とした値です。3つの温度の定義を下の説明と合わせて確認してください。": "Complete. Temperatures are in units of t. See the explanations below for the three temperature definitions.",
  "グラフの読み込みに失敗しました。再読み込みしてください。": "Could not load the plots. Please reload the page.",
  "このブラウザーではバックグラウンド計算を利用できません。": "This browser does not support background calculations.",
  "運動量メッシュMは偶数にしてください。": "The momentum mesh M must be even.",
  "計算ファイルを読み込めませんでした。ページを再読み込みしてください。": "Could not load the calculation code. Please reload the page.",
  "計算を開始します。": "Starting calculation.",
  "結果の表示に失敗しました：{0}": "Could not display the result: {0}",
  "計算を停止しました。前回の完了した結果は保持しています。": "Calculation stopped. The last completed result is retained.",
  "{0} は{1}〜{2}{3}にしてください。": "{0}: choose a value between {1} and {2}{3}.",
  "ねじれ角": "Twist angle",
  "打ち切りR": "Cutoff R",
  "経路の分割数": "Path subdivisions",
  "BMバンドを計算中：{0}/{1}点": "Calculating BM bands: {0}/{1} points",
  "打ち切りR={0}→{1}を確認中：{2}/4点": "Comparing cutoffs R={0}→{1}: {2}/4 points",
  "面の分割数": "Surface subdivisions",
  "平面波の範囲": "Plane-wave cutoff",
  "六角形内のバンドを計算中… {0}%": "Calculating bands over the hexagon… {0}%",
  "分母q": "Denominator q",
  "分子p": "Numerator p",
  "最大分母Q": "Maximum denominator Q",
  "磁束ごとのバンドを計算中：{0}/{1}": "Calculating bands at each flux: {0}/{1}",
  "磁気サブバンドを計算中：{0}/81点": "Calculating magnetic subbands: {0}/81 points",
  "未知の計算です。": "Unknown calculation type.",
  "格子サイズは3〜128の整数、温度は0〜10⁶、|J|は10⁶以下にしてください。": "Lattice size must be an integer from 3 to 128, temperature between 0 and 10⁶, and |J| at most 10⁶.",
  "Wolff更新はJ > 0、T > 0で使用します。": "Wolff updates require J > 0 and T > 0.",
  "比熱にはT > 0と2点以上の測定が必要です。": "Heat capacity requires T > 0 and at least two measurements.",
  "Nは4〜96の整数、Jは0より大きく10⁴以下、Tは0〜10⁴にしてください。": "N must be an integer from 4 to 96, J positive and at most 10⁴, and T between 0 and 10⁴.",
  "Wolff更新にはT > 0が必要です。": "Wolff updates require T > 0.",
  "比熱にはT > 0と2サンプル以上が必要です。": "Heat capacity requires T > 0 and at least two samples.",
  "各Binに2点以上、Bin数2以上が必要です。": "Use at least two bins with at least two samples in each.",
  "U > 0、0 < n < 2、Mは16〜256の偶数にしてください。": "Use U > 0, 0 < n < 2, and an even M between 16 and 256.",
  "この運動量メッシュでは低温のpairingを分解できません。Mを増やすかUを大きくしてください。": "This momentum mesh cannot resolve low-temperature pairing. Increase M or U.",
  "低温の運動量積分を分解できず、対形成温度の方程式が収束しません。Mを増やすかUを大きくしてください。": "The pairing-temperature equation did not converge because low-temperature momentum integrals are unresolved. Increase M or U.",
  "温度は0以上の有限値にしてください。": "Temperature must be finite and nonnegative.",
  "ギャップ・粒子数方程式が収束しませんでした。Mやパラメータを変更してください。": "The gap and number equations did not converge. Change M or the parameters.",
  "温度点数は21〜121、Mは128以下にしてください。": "Use 21–121 temperature points and M at most 128.",
  "ギャップ・粒子数方程式からpairing温度と位相の温度スケールを計算中…": "Solving the gap and number equations for pairing and phase temperature scales…",
  "運動量メッシュを{0}→{1}に増やして収束を確認中…": "Refining the momentum mesh {0}→{1}…",
  "Δ(T)・位相剛性を計算中：{0}/{1}点": "Calculating Δ(T) and phase stiffness: {0}/{1} points",
  "整数": "whole number",
  "数値": "number",
  "の整数": " (whole numbers only)",
  "熱化中": "Thermalizing",
  "計測中": "Measuring",
  "ランダム": "random",
  "整列": "aligned"
};
  const patterns = Object.entries(catalog).filter(([key]) => /\{\d+\}/.test(key)).map(([key, value]) => {
    const indices = [...key.matchAll(/\{(\d+)\}/g)].map(m => Number(m[1]));
    const pieces = key.split(/\{\d+\}/).map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    return { regex: new RegExp('^' + pieces.join('(.*?)') + '$', 's'), value, indices, weight: pieces.join('').length };
  }).sort((a, b) => b.weight - a.weight);
  function translate(value) {
    const message = String(value);
    if (Object.prototype.hasOwnProperty.call(catalog, message)) return catalog[message];
    // Kernels return formatted messages; keep adjacent numeric and integer fields distinct.
    const range = message.match(/^(.*?) は([\d.eE+-]+)〜([\d.eE+-]+)(の整数)?にしてください。$/);
    if (range) return `${translate(range[1])}: choose ${range[4] ? 'a whole number' : 'a value'} between ${range[2]} and ${range[3]}.`;
    for (const { regex, value: target, indices } of patterns) {
      const match = message.match(regex);
      if (match) {
        const args = []; indices.forEach((index, i) => { args[index] = translate(match[i + 1]); });
        return target.replace(/\{(\d+)\}/g, (_, i) => args[i]);
      }
    }
    return message;
  }
  function text(strings, ...values) {
    const en = root.document?.documentElement?.lang === 'en';
    if (!Array.isArray(strings)) return en ? translate(strings) : strings;
    const key = strings.reduce((out, s, i) => out + (i ? '{' + (i - 1) + '}' : '') + s, '');
    if (en && Object.prototype.hasOwnProperty.call(catalog, key)) return catalog[key].replace(/\{(\d+)\}/g, (_, i) => translate(values[i]));
    const original = strings.reduce((out, s, i) => out + (i ? values[i - 1] : '') + s, '');
    return en ? translate(original) : original;
  }
  const api = { text, translate, catalog };
  root.PhysicsI18n = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(globalThis);
