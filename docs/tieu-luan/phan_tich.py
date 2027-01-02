"""Phân tích dữ liệu cho Chương 3 của tiểu luận.

Cách dùng:
    pip install pandas numpy scipy statsmodels factor_analyzer "scikit-learn<1.6"
    python3 phan_tich.py du_lieu.csv > ket_qua.txt

File CSV theo mẫu `mau_nhap_lieu.csv`:
    gioi_tinh   : 0 = nữ, 1 = nam
    da_hoc_truoc: 0 = chưa học tiếng Trung trước khi vào ĐH, 1 = đã học
    ICL1..EF4   : điểm Likert 1–5
"""
import sys

import numpy as np
import pandas as pd
from factor_analyzer import FactorAnalyzer
from factor_analyzer.factor_analyzer import calculate_bartlett_sphericity, calculate_kmo
from scipy import stats
import statsmodels.api as sm
from statsmodels.stats.outliers_influence import variance_inflation_factor

SCALES = {
    "ICL": ["ICL1", "ICL2", "ICL3", "ICL4"],
    "ECL": ["ECL1", "ECL2", "ECL3", "ECL4"],
    "GCL": ["GCL1", "GCL2", "GCL3", "GCL4"],
    "SE": ["SE1", "SE2", "SE3", "SE4"],
    "IM": ["IM1", "IM2", "IM3"],
    "EM": ["EM1", "EM2", "EM3"],
    "EF": ["EF1", "EF2", "EF3", "EF4"],
}
LOAD = ["ICL", "ECL", "GCL"]
OUTCOMES = ["IM", "EF"]
CONTROLS = ["gioi_tinh", "da_hoc_truoc"]


def muc_do(m):
    for cut, label in [(1.80, "rất thấp"), (2.60, "thấp"), (3.40, "trung bình"), (4.20, "cao")]:
        if m <= cut:
            return label
    return "rất cao"


def cronbach(items: pd.DataFrame):
    k = items.shape[1]
    alpha = k / (k - 1) * (1 - items.var(ddof=1).sum() / items.sum(axis=1).var(ddof=1))
    citc = {c: items[c].corr(items.drop(columns=c).sum(axis=1)) for c in items}
    return alpha, citc


def section(title):
    print(f"\n{'=' * 70}\n{title}\n{'=' * 70}")


def clean(df):
    items = [c for cols in SCALES.values() for c in cols]
    n0 = len(df)
    df = df[df[items].isna().mean(axis=1) <= 0.10]
    df = df[df[items].nunique(axis=1) > 1]  # loại phiếu chọn một đáp án cho mọi câu
    df = df.dropna(subset=items + CONTROLS)
    print(f"Phiếu ban đầu: {n0}; phiếu hợp lệ: {len(df)}; loại: {n0 - len(df)}")
    return df.reset_index(drop=True)


def main(path):
    df = clean(pd.read_csv(path))

    section("3.1. ĐẶC ĐIỂM MẪU")
    for c, labels in [("gioi_tinh", {0: "Nữ", 1: "Nam"}),
                      ("da_hoc_truoc", {0: "Chưa học trước", 1: "Đã học trước"})]:
        counts = df[c].map(labels).value_counts()
        for k, v in counts.items():
            print(f"{k:<16} n = {v:<4} ({v / len(df):.1%})")

    section("3.2. ĐỘ TIN CẬY (Cronbach's Alpha; đạt khi α ≥ 0,70 và tương quan biến–tổng ≥ 0,30)")
    for name, cols in SCALES.items():
        a, citc = cronbach(df[cols])
        low = [f"{c}={r:.2f}" for c, r in citc.items() if r < 0.30]
        print(f"{name:<4} α = {a:.3f}  " + ("OK" if a >= 0.70 and not low else f"CẦN XEM LẠI {low}"))

    section("3.3. EFA (principal axis, xoay promax)")
    blocks = {"Biến độc lập + trung gian": LOAD + ["SE"], "Biến phụ thuộc": ["IM", "EM", "EF"]}
    for label, names in blocks.items():
        cols = [c for n in names for c in SCALES[n]]
        X = df[cols]
        chi2, p = calculate_bartlett_sphericity(X)
        _, kmo = calculate_kmo(X)
        fa = FactorAnalyzer(n_factors=len(names), method="principal", rotation="promax")
        fa.fit(X)
        cum = fa.get_factor_variance()[2][-1]
        print(f"\n[{label}] KMO = {kmo:.3f}; Bartlett χ² = {chi2:.2f}, p = {p:.4f}; "
              f"phương sai trích = {cum:.1%}")
        loadings = pd.DataFrame(fa.loadings_, index=cols,
                                columns=[f"F{i + 1}" for i in range(len(names))])
        print(loadings.round(3).where(loadings.abs() >= 0.30, "").to_string())

    for n, cols in SCALES.items():
        df[n] = df[cols].mean(axis=1)

    section("3.4–3.5. THỐNG KÊ MÔ TẢ THEO THANG ĐO")
    for n in SCALES:
        print(f"{n:<4} M = {df[n].mean():.2f}  SD = {df[n].std():.2f}  "
              f"Median = {df[n].median():.2f}  → mức {muc_do(df[n].mean())}")
    print("\nTừng biến quan sát:")
    for cols in SCALES.values():
        for c in cols:
            print(f"  {c:<5} M = {df[c].mean():.2f}  SD = {df[c].std():.2f}")

    section("3.6. TƯƠNG QUAN PEARSON (* p<.05, ** p<.01)")
    names = list(SCALES)
    rows = []
    for a in names:
        row = []
        for b in names:
            if a == b:
                row.append("1")
                continue
            r, p = stats.pearsonr(df[a], df[b])
            row.append(f"{r:.2f}{'**' if p < .01 else '*' if p < .05 else ''}")
        rows.append(row)
    print(pd.DataFrame(rows, index=names, columns=names).to_string())

    section("3.7. HỒI QUY BỘI (H1–H3)")
    preds = LOAD + CONTROLS
    Xc = sm.add_constant(df[preds])
    print("VIF:", {p: round(variance_inflation_factor(Xc.values, i + 1), 2) for i, p in enumerate(preds)})
    z = df[preds + OUTCOMES + ["SE"]].apply(stats.zscore)
    for y in OUTCOMES:
        m = sm.OLS(df[y], Xc).fit()
        mb = sm.OLS(z[y], sm.add_constant(z[preds])).fit()
        print(f"\nBiến phụ thuộc: {y}   R² = {m.rsquared:.3f}, R² hiệu chỉnh = {m.rsquared_adj:.3f}, "
              f"F = {m.fvalue:.2f}, p = {m.f_pvalue:.4f}")
        for p in preds:
            print(f"  {p:<13} B = {m.params[p]:+.3f}  β = {mb.params[p]:+.3f}  "
                  f"t = {m.tvalues[p]:+.2f}  p = {m.pvalues[p]:.4f}")
        print(f"  Jarque–Bera phần dư p = {stats.jarque_bera(m.resid).pvalue:.4f}; "
              f"Breusch–Pagan p = {sm.stats.het_breuschpagan(m.resid, Xc)[1]:.4f}")

    section("3.8. TRUNG GIAN QUA SE (tương đương PROCESS Model 4, bootstrap 5.000)")
    rng = np.random.default_rng(2026)
    B = 5000
    for y in OUTCOMES:
        for x in LOAD:
            covs = [c for c in LOAD if c != x] + CONTROLS

            def ab(d):
                a = sm.OLS(d["SE"], sm.add_constant(d[[x] + covs])).fit().params[x]
                fit_y = sm.OLS(d[y], sm.add_constant(d[[x, "SE"] + covs])).fit()
                return a, fit_y.params["SE"], fit_y.params[x]

            a, b, c_direct = ab(df)
            boot = np.empty(B)
            for i in range(B):
                d = df.iloc[rng.integers(0, len(df), len(df))]
                ba, bb, _ = ab(d)
                boot[i] = ba * bb
            lo, hi = np.percentile(boot, [2.5, 97.5])
            sig = "CÓ trung gian" if lo > 0 or hi < 0 else "không có ý nghĩa"
            print(f"{x} → SE → {y}: a = {a:+.3f}, b = {b:+.3f}, gián tiếp ab = {a * b:+.3f} "
                  f"[95% CI {lo:+.3f}; {hi:+.3f}] → {sig}; trực tiếp c' = {c_direct:+.3f}")

    section("3.9. SO SÁNH THEO NHÓM ĐÃ/CHƯA HỌC TRƯỚC (H5)")
    g0, g1 = df[df.da_hoc_truoc == 0], df[df.da_hoc_truoc == 1]
    for n in SCALES:
        lev = stats.levene(g0[n], g1[n]).pvalue
        t = stats.ttest_ind(g1[n], g0[n], equal_var=lev >= .05)
        u = stats.mannwhitneyu(g1[n], g0[n])
        pooled = np.sqrt(((len(g0) - 1) * g0[n].var() + (len(g1) - 1) * g1[n].var()) / (len(df) - 2))
        d = (g1[n].mean() - g0[n].mean()) / pooled
        print(f"{n:<4} Chưa học M = {g0[n].mean():.2f} | Đã học M = {g1[n].mean():.2f} | "
              f"t = {t.statistic:+.2f}, p = {t.pvalue:.4f} | Cohen's d = {d:+.2f} | "
              f"Mann–Whitney p = {u.pvalue:.4f}")
    print(f"\nLưu ý: {len(SCALES)} phép so sánh; ngưỡng Bonferroni α = {0.05 / len(SCALES):.4f}.")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
