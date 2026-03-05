import React, { useEffect, useMemo, useState } from "react";
import { apiGet, apiPost } from "./api/client";
import { PriceChart } from "./components/PriceChart";

type TabKey = "macro" | "t1" | "research" | "advisor";
const tabs: { key: TabKey; label: string }[] = [
  { key: "macro", label: "宏观与政策" },
  { key: "t1", label: "昨日ETF行情(T-1)" },
  { key: "research", label: "ETF画像与历史" },
  { key: "advisor", label: "我的投资决策" },
];

function cx(...cls: Array<string | false | undefined>) {
  return cls.filter(Boolean).join(" ");
}

function Card({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-white shadow-sm border border-slate-200 p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div className="text-slate-900 font-semibold">{title}</div>
        {right}
      </div>
      {children}
    </div>
  );
}

function ConclusionCard({
  title,
  oneLiner,
  bullets,
  actions,
}: {
  title: string;
  oneLiner: string;
  bullets: string[];
  actions: Array<{ label: string; onClick: () => void }>;
}) {
  return (
    <div className="rounded-2xl bg-slate-900 text-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-sm opacity-80">{title}</div>
          <div className="text-xl font-bold mt-1">{oneLiner}</div>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {actions.map((a, i) => (
            <button key={i} onClick={a.onClick} className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-sm">
              {a.label}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 grid md:grid-cols-3 gap-3">
        {bullets.slice(0, 3).map((b, i) => (
          <div key={i} className="rounded-xl bg-white/10 p-3 text-sm">{b}</div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [tab, setTab] = useState<TabKey>("macro");
  const [market, setMarket] = useState<"CN" | "HK" | "US">("CN");
  const [beginnerMode, setBeginnerMode] = useState(true);

  // ✅ 核心：上一交易日（由后端返回）
  const [t1Date, setT1Date] = useState<string>("");

  // 模块1：宏观
  const [macroRange, setMacroRange] = useState<"7d" | "30d" | "90d">("30d");
  const [macroEvents, setMacroEvents] = useState<any[]>([]);

  // 模块2：昨日行情
  const [t1Overview, setT1Overview] = useState<any>(null);
  const [t1InflowTop, setT1InflowTop] = useState<any[]>([]);

  // 模块3：ETF研究
  const [selectedEtf, setSelectedEtf] = useState("510300");
  const [etfProfile, setEtfProfile] = useState<any>(null);
  const [tsData, setTsData] = useState<Array<{ date: string; close: number }>>([]);

  // 模块4：我的持仓与建议
  const [goal, setGoal] = useState({ horizonYears: 5, risk: "稳健", targetReturn: 0.08, maxDrawdown: 0.25 });
  const [portfolio, setPortfolio] = useState<Array<{ ticker: string; name: string; weight: number; cost: number }>>([
    { ticker: "510300", name: "沪深300ETF", weight: 0.45, cost: 3.92 },
    { ticker: "159915", name: "创业板ETF", weight: 0.25, cost: 2.18 },
    { ticker: "510880", name: "红利ETF", weight: 0.30, cost: 1.74 },
  ]);
  const weightSum = useMemo(() => portfolio.reduce((s, p) => s + (Number.isFinite(p.weight) ? p.weight : 0), 0), [portfolio]);
  const [advice, setAdvice] = useState<any>(null);
  const [adviceErr, setAdviceErr] = useState<string>("");

  /** 1) 先拉 asof(T-1) —— 你截图里日期不更新就是缺这一步 */
  useEffect(() => {
    apiGet<{ prev_trade_day: string }>(`/api/market/asof?market=${market}`)
      .then((d) => setT1Date(d.prev_trade_day))
      .catch(() => setT1Date(""));
  }, [market]);

  /** 2) 模块1：宏观事件 */
  useEffect(() => {
    apiGet<{ events: any[] }>(`/api/macro/events?market=${market}&range=${macroRange}`)
      .then((d) => setMacroEvents(d.events ?? []))
      .catch(() => setMacroEvents([]));
  }, [market, macroRange]);

  /** 3) 模块2：昨日概览 + 榜单（用 t1Date） */
  useEffect(() => {
    if (!t1Date) return;
    apiGet(`/api/market/etf/overview?market=${market}&date=${t1Date}`)
      .then(setT1Overview)
      .catch(() => setT1Overview(null));

    apiGet<any[]>(`/api/market/etf/rankings?market=${market}&date=${t1Date}&type=inflow`)
      .then(setT1InflowTop)
      .catch(() => setT1InflowTop([]));
  }, [market, t1Date]);

  /** 4) 模块3：ETF画像 + 走势（end 对齐到 t1Date，保证“上一交易日收盘”） */
  useEffect(() => {
    if (!selectedEtf) return;
    apiGet(`/api/etf/${selectedEtf}/profile?market=${market}`)
      .then(setEtfProfile)
      .catch(() => setEtfProfile(null));
  }, [market, selectedEtf]);

  useEffect(() => {
    if (!selectedEtf || !t1Date) return;
    apiGet<{ series: Array<{ date: string; close: number }> }>(
      `/api/etf/${selectedEtf}/timeseries?market=${market}&end=${t1Date}&range=1y`
    )
      .then((d) => setTsData(d.series ?? []))
      .catch(() => setTsData([]));
  }, [market, selectedEtf, t1Date]);

  /** 5) 模块4：生成建议 */
  async function generateAdvice() {
    setAdviceErr("");
    try {
      const res = await apiPost(`/api/portfolio/analyze`, {
        market,
        t1Date,
        goal,
        portfolio,
      });
      setAdvice(res);
    } catch (e: any) {
      setAdvice(null);
      setAdviceErr(String(e?.message || e));
    }
  }

  /** 顶部每个模块一句话结论（简单版） */
  const macroOneLiner = "宏观：用“方向+风险”理解政策，不用死记术语；新手以稳为主，分批执行。";
  const t1OneLiner = `昨日行情：资金/热度以ETF为准（日期=${t1Date || "加载中..."}）。`;
  const researchOneLiner = `ETF研究：${selectedEtf} ${etfProfile?.name ?? ""}（走势截止到T-1）。`;
  const advisorOneLiner = `我的决策：把建议写成“动作清单”（加/减/不动 + 分批 + 触发条件）。`;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="font-bold text-slate-900">ETF 四模块完整网页</div>

          <div className="ml-auto flex items-center gap-2">
            <select className="border border-slate-200 rounded-xl px-2 py-1 text-sm" value={market} onChange={(e) => setMarket(e.target.value as any)}>
              <option value="CN">A股ETF</option>
              <option value="HK">港股ETF</option>
              <option value="US">美股ETF</option>
            </select>

            <input
              className="border border-slate-200 rounded-xl px-3 py-1 text-sm w-56"
              placeholder="搜索ETF：代码/名称（回车）"
              onKeyDown={(e) => {
                if (e.key === "Enter") setSelectedEtf((e.target as HTMLInputElement).value.trim() || selectedEtf);
              }}
            />

            <button
              onClick={() => setBeginnerMode((v) => !v)}
              className={cx("px-3 py-2 rounded-xl text-sm", beginnerMode ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}
              title="新手：更少信息；专业：更多细节"
            >
              {beginnerMode ? "新手模式" : "专业模式"}
            </button>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 pb-2 flex gap-2 flex-wrap">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cx("px-3 py-2 rounded-xl text-sm", tab === t.key ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200")}
            >
              {t.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-4">
        {/* Conclusion */}
        {tab === "macro" && (
          <ConclusionCard
            title={`宏观与政策（近${macroRange.toUpperCase()}）`}
            oneLiner={macroOneLiner}
            bullets={[
              "看政策→先问：流动性更松还是更紧？风险偏好更高还是更低？",
              "看影响→把政策翻译成“可能利好/利空哪些ETF篮子”。",
              "做动作→任何操作分2-3次，设置触发条件。",
            ]}
            actions={[
              { label: "去看昨日行情", onClick: () => setTab("t1") },
              { label: "去做我的建议", onClick: () => setTab("advisor") },
            ]}
          />
        )}

        {tab === "t1" && (
          <ConclusionCard
            title={`昨日行情（T-1：${t1Date || "加载中..." }）`}
            oneLiner={t1OneLiner}
            bullets={[
              "日期由后端交易日历计算，周末/节假日也正确。",
              "榜单只看ETF，减少噪音。",
              "点榜单ETF → 自动跳到研究页看走势与画像。",
            ]}
            actions={[
              { label: "去ETF研究", onClick: () => setTab("research") },
              { label: "去我的决策", onClick: () => setTab("advisor") },
            ]}
          />
        )}

        {tab === "research" && (
          <ConclusionCard
            title={`ETF画像与历史（${selectedEtf}）`}
            oneLiner={researchOneLiner}
            bullets={[
              "走势截止到T-1（上一交易日收盘），保证对齐。",
              "先看风险/回撤，再看估值与资金趋势。",
              "想买就分批，别一次梭哈。",
            ]}
            actions={[
              { label: "去昨日榜单选ETF", onClick: () => setTab("t1") },
              { label: "加入持仓去决策", onClick: () => {
                if (etfProfile?.ticker) {
                  const exists = portfolio.some(p => p.ticker === etfProfile.ticker);
                  if (!exists) setPortfolio([...portfolio, { ticker: etfProfile.ticker, name: etfProfile.name, weight: 0, cost: 0 }]);
                }
                setTab("advisor");
              }},
            ]}
          />
        )}

        {tab === "advisor" && (
          <ConclusionCard
            title="我的投资决策"
            oneLiner={advisorOneLiner}
            bullets={[
              "先把权重合计调到1.00，再生成建议。",
              "建议输出成清单：动作/理由/分批/触发条件。",
              "每月一次再平衡，流程化胜过猜涨跌。",
            ]}
            actions={[
              { label: "生成建议", onClick: generateAdvice },
              { label: "去看昨日行情", onClick: () => setTab("t1") },
            ]}
          />
        )}

        {/* Content */}
        {tab === "macro" && (
          <>
            <div className="flex items-center gap-2">
              <div className="text-slate-900 font-semibold">时间范围：</div>
              {(["7d", "30d", "90d"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setMacroRange(r)}
                  className={cx("px-3 py-1 rounded-full text-sm", macroRange === r ? "bg-slate-900 text-white" : "bg-white border border-slate-200 text-slate-700")}
                >
                  {r.toUpperCase()}
                </button>
              ))}
              <div className="ml-auto text-xs text-slate-500">市场：{market}</div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {(["货币", "财政", "消息"] as const).map((cat) => (
                <Card key={cat} title={`${cat}（近${macroRange.toUpperCase()}）`}>
                  <div className="space-y-3 text-sm text-slate-700">
                    {macroEvents.filter((e) => e.category === cat).map((e, idx) => (
                      <div key={idx} className="border-l-2 border-slate-200 pl-3">
                        <div className="text-xs text-slate-500">{e.date}</div>
                        <div className="font-medium text-slate-900">{e.title}</div>
                        <div className="text-slate-700">{e.impact}</div>
                        {!beginnerMode && (
                          <div className="text-xs text-slate-500 mt-1">
                            {(e.tags ?? []).join(" / ")}
                          </div>
                        )}
                      </div>
                    ))}
                    {macroEvents.filter((e) => e.category === cat).length === 0 && (
                      <div className="text-slate-500">暂无数据</div>
                    )}
                  </div>
                </Card>
              ))}
            </div>
          </>
        )}

        {tab === "t1" && (
          <>
            <div className="grid md:grid-cols-4 gap-4">
              <Card title="上涨占比">
                <div className="text-2xl font-bold text-slate-900">{t1Overview ? `${Math.round(t1Overview.upRatio * 100)}%` : "—"}</div>
                <div className="text-xs text-slate-500 mt-1">日期：{t1Date || "加载中..."}</div>
              </Card>
              <Card title="总成交额(亿元)">
                <div className="text-2xl font-bold text-slate-900">{t1Overview ? t1Overview.totalAmountYi?.toFixed?.(1) : "—"}</div>
              </Card>
              <Card title="总净流入(亿元)">
                <div className="text-2xl font-bold text-slate-900">{t1Overview ? t1Overview.totalInflowYi?.toFixed?.(1) : "—"}</div>
              </Card>
              <Card title="波动分位(示例)">
                <div className="text-2xl font-bold text-slate-900">{t1Overview ? `${Math.round(t1Overview.volPctile * 100)}%` : "—"}</div>
              </Card>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <Card title="净流入Top（点击进研究页）" right={<span className="text-xs text-slate-500">日期={t1Date || "…"}</span>}>
                <div className="divide-y divide-slate-200">
                  {t1InflowTop.map((x) => (
                    <button
                      key={x.ticker}
                      className="w-full text-left py-3 hover:bg-slate-50 rounded-xl px-2"
                      onClick={() => {
                        setSelectedEtf(x.ticker);
                        setTab("research");
                      }}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium text-slate-900">{x.ticker} {x.name}</div>
                          <div className="text-xs text-slate-500">净流入：{x.inflow} 亿元</div>
                        </div>
                        <div className="text-sm text-slate-900">{x.pct >= 0 ? `↑ +${x.pct}%` : `↓ ${x.pct}%`}</div>
                      </div>
                    </button>
                  ))}
                  {t1InflowTop.length === 0 && <div className="text-slate-500 p-3">暂无榜单数据</div>}
                </div>
              </Card>

              <Card title="提示（新手看这里）">
                <ul className="list-disc ml-5 text-sm text-slate-700 space-y-2">
                  <li>“昨日行情”永远对齐到 <b>T-1</b>（上一交易日）。</li>
                  <li>榜单只是“发生了什么”，不是“必须买”。</li>
                  <li>点进去研究页，看风险/回撤/走势，再决定是否纳入组合。</li>
                </ul>
              </Card>
            </div>
          </>
        )}

        {tab === "research" && (
          <>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="text-slate-900 font-semibold">研究ETF：</div>
              <div className="px-3 py-1 rounded-full bg-white border border-slate-200 text-sm">{selectedEtf} {etfProfile?.name ?? ""}</div>
              <div className="ml-auto text-xs text-slate-500">走势截止：{t1Date || "加载中..."}</div>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <Card title="走势（已接图表）" right={<span className="text-xs text-slate-500">end=T-1</span>}>
                  <PriceChart data={tsData} />
                </Card>
              </div>

              <Card title="ETF画像（简版）">
                {etfProfile ? (
                  <div className="text-sm text-slate-700 space-y-2">
                    <div className="flex justify-between"><span>分类</span><span className="text-slate-900">{etfProfile.category}</span></div>
                    <div className="flex justify-between"><span>跟踪指数</span><span className="text-slate-900">{etfProfile.index}</span></div>
                    <div className="flex justify-between"><span>费率</span><span className="text-slate-900">{etfProfile.feePct}%</span></div>
                    <div className="flex justify-between"><span>规模(AUM)</span><span className="text-slate-900">{etfProfile.aumYi} 亿元</span></div>
                    <div className="flex justify-between"><span>流动性评分</span><span className="text-slate-900">{etfProfile.liquidityScore}/10</span></div>
                    {!beginnerMode && (
                      <>
                        <div className="mt-3 pt-3 border-t border-slate-200">
                          <div className="text-xs text-slate-500 mb-1">估值分位（示例）</div>
                          <div className="flex justify-between"><span>PE分位</span><span className="text-slate-900">{Math.round(etfProfile.valuation?.pePctile * 100)}%</span></div>
                          <div className="flex justify-between"><span>PB分位</span><span className="text-slate-900">{Math.round(etfProfile.valuation?.pbPctile * 100)}%</span></div>
                        </div>
                        <div className="mt-3 pt-3 border-t border-slate-200">
                          <div className="text-xs text-slate-500 mb-1">风险（示例）</div>
                          <div className="flex justify-between"><span>年化波动</span><span className="text-slate-900">{Math.round(etfProfile.risk?.vol * 100)}%</span></div>
                          <div className="flex justify-between"><span>最大回撤</span><span className="text-slate-900">{Math.round(etfProfile.risk?.mdd * 100)}%</span></div>
                        </div>
                      </>
                    )}

                    <button
                      className="mt-3 w-full px-3 py-2 rounded-xl bg-slate-900 text-white text-sm hover:opacity-90"
                      onClick={() => {
                        const exists = portfolio.some((p) => p.ticker === etfProfile.ticker);
                        if (!exists) setPortfolio([...portfolio, { ticker: etfProfile.ticker, name: etfProfile.name, weight: 0, cost: 0 }]);
                        setTab("advisor");
                      }}
                    >
                      加入持仓 → 去模块4生成建议
                    </button>
                  </div>
                ) : (
                  <div className="text-slate-500">加载中/暂无画像数据</div>
                )}
              </Card>
            </div>
          </>
        )}

        {tab === "advisor" && (
          <>
            <div className="grid md:grid-cols-2 gap-4">
              <Card title="输入：目标（新手可理解）">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <label className="space-y-1">
                    <div className="text-slate-600">投资期限（年）</div>
                    <input type="number" className="w-full border border-slate-200 rounded-xl px-3 py-2"
                      value={goal.horizonYears}
                      onChange={(e) => setGoal({ ...goal, horizonYears: Number(e.target.value) })}
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="text-slate-600">风险偏好</div>
                    <select className="w-full border border-slate-200 rounded-xl px-3 py-2"
                      value={goal.risk}
                      onChange={(e) => setGoal({ ...goal, risk: e.target.value })}
                    >
                      <option value="保守">保守</option>
                      <option value="稳健">稳健</option>
                      <option value="进取">进取</option>
                    </select>
                  </label>

                  <label className="space-y-1">
                    <div className="text-slate-600">年化目标收益（示例）</div>
                    <input type="number" step="0.01" className="w-full border border-slate-200 rounded-xl px-3 py-2"
                      value={goal.targetReturn}
                      onChange={(e) => setGoal({ ...goal, targetReturn: Number(e.target.value) })}
                    />
                  </label>

                  <label className="space-y-1">
                    <div className="text-slate-600">最大回撤容忍（示例）</div>
                    <input type="number" step="0.01" className="w-full border border-slate-200 rounded-xl px-3 py-2"
                      value={goal.maxDrawdown}
                      onChange={(e) => setGoal({ ...goal, maxDrawdown: Number(e.target.value) })}
                    />
                  </label>
                </div>

                <div className="mt-3 text-xs text-slate-500">
                  日期锚：T-1={t1Date || "加载中..."}（建议生成会引用这个时间点的数据）
                </div>
              </Card>

              <Card title="输入：我的持仓" right={<span className="text-xs text-slate-500">权重合计：{weightSum.toFixed(2)}（建议=1.00）</span>}>
                <div className="space-y-2">
                  {portfolio.map((p, idx) => (
                    <div key={p.ticker} className="grid grid-cols-12 gap-2 items-center">
                      <div className="col-span-5 text-sm">
                        <div className="font-medium text-slate-900">{p.ticker} {p.name}</div>
                        <div className="text-xs text-slate-500">成本：{p.cost}</div>
                      </div>
                      <div className="col-span-4">
                        <input
                          type="number"
                          step="0.01"
                          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm"
                          value={p.weight}
                          onChange={(e) => {
                            const next = [...portfolio];
                            next[idx] = { ...next[idx], weight: Number(e.target.value) };
                            setPortfolio(next);
                          }}
                        />
                        <div className="text-xs text-slate-500 mt-1">权重（0~1）</div>
                      </div>
                      <div className="col-span-3 flex justify-end">
                        <button className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm hover:bg-slate-200"
                          onClick={() => setPortfolio(portfolio.filter((x) => x.ticker !== p.ticker))}
                        >
                          删除
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  className="mt-3 w-full px-3 py-2 rounded-xl bg-slate-900 text-white text-sm hover:opacity-90"
                  onClick={generateAdvice}
                >
                  生成决策建议
                </button>

                {adviceErr ? <div className="mt-2 text-xs text-slate-900">⚠️ {adviceErr}</div> : null}
              </Card>
            </div>

            <Card title="输出：行动清单（可执行）" right={<span className="text-xs text-slate-500">动作/理由/分批/触发条件</span>}>
              {!advice ? (
                <div className="text-slate-500">暂无建议（点击上方“生成决策建议”）</div>
              ) : (
                <div className="space-y-3">
                  {advice.issues?.length ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
                      <div className="font-medium text-slate-900 mb-1">需要先处理的问题：</div>
                      <ul className="list-disc ml-5">
                        {advice.issues.map((x: string, i: number) => <li key={i}>{x}</li>)}
                      </ul>
                    </div>
                  ) : null}

                  {(advice.actions ?? []).map((a: any, i: number) => (
                    <div key={i} className="rounded-2xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-sm text-slate-600">
                            动作：<b className="text-slate-900">{a.action}</b>
                            {a.ticker ? <span className="ml-2">对象：<b className="text-slate-900">{a.ticker} {a.name}</b></span> : null}
                          </div>
                          <div className="mt-2 text-slate-900 font-semibold">{a.reason}</div>
                        </div>
                      </div>
                      <div className="mt-3 grid md:grid-cols-2 gap-3 text-sm">
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                          <div className="text-slate-600 text-xs mb-1">执行方式</div>
                          <div className="text-slate-900">{a.execution}</div>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                          <div className="text-slate-600 text-xs mb-1">触发条件</div>
                          <div className="text-slate-900">{a.triggers}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}
      </main>
    </div>
  );
}