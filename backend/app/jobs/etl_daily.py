from datetime import datetime, timedelta
import pandas as pd
import pytz
import exchange_calendars as xcals
import akshare as ak

from sqlalchemy.dialects.postgresql import insert
from ..db import SessionLocal
from ..models import ETFMaster, ETFDaily

def last_open_day_cn() -> str:
    cal = xcals.get_calendar("XSHG")
    tz = pytz.timezone("Asia/Shanghai")
    today = datetime.now(tz).date()
    start = (today - timedelta(days=60)).strftime("%Y-%m-%d")
    end = today.strftime("%Y-%m-%d")
    sessions = cal.sessions_in_range(start, end)
    ds = [s.date() for s in sessions]
    d = max([x for x in ds if x <= today], default=today)
    return d.isoformat()

def pick_col(df: pd.DataFrame, names):
    for n in names:
        if n in df.columns:
            return n
    return None

def main():
    asof = last_open_day_cn()
    print("ETL asof =", asof)

    df = ak.fund_etf_spot_em()

    c_code = pick_col(df, ["代码", "基金代码"])
    c_name = pick_col(df, ["名称", "基金简称"])
    c_close = pick_col(df, ["最新价", "最新", "收盘", "价格"])
    c_pct = pick_col(df, ["涨跌幅", "涨跌幅(%)"])
    c_vol = pick_col(df, ["成交量", "成交量(手)"])
    c_amt = pick_col(df, ["成交额", "成交额(元)"])
    c_inflow = pick_col(df, ["主力净流入-净额", "资金净流入", "净流入"])

    if not c_code or not c_name:
        raise RuntimeError(f"找不到ETF代码/名称列：{df.columns.tolist()[:30]}")

    out = pd.DataFrame({
        "ticker": df[c_code].astype(str),
        "name": df[c_name].astype(str),
        "close": pd.to_numeric(df[c_close], errors="coerce") if c_close else None,
        "pct": pd.to_numeric(df[c_pct], errors="coerce") if c_pct else None,
        "volume": pd.to_numeric(df[c_vol], errors="coerce") if c_vol else None,
        "amount": pd.to_numeric(df[c_amt], errors="coerce") if c_amt else None,
        "net_inflow": pd.to_numeric(df[c_inflow], errors="coerce") if c_inflow else None,
    }).dropna(subset=["ticker", "name"])

    db = SessionLocal()
    try:
        for r in out[["ticker", "name"]].itertuples(index=False):
            stmt = insert(ETFMaster).values(ticker=r.ticker, name=r.name, market="CN") \
                .on_conflict_do_update(index_elements=["ticker"], set_={"name": r.name, "market": "CN"})
            db.execute(stmt)

        for r in out.itertuples(index=False):
            stmt = insert(ETFDaily).values(
                ticker=r.ticker,
                date=asof,
                close=float(r.close) if pd.notna(r.close) else None,
                pct=float(r.pct) if pd.notna(r.pct) else None,
                volume=int(r.volume) if pd.notna(r.volume) else None,
                amount=float(r.amount) if pd.notna(r.amount) else None,
                net_inflow=float(r.net_inflow) if pd.notna(r.net_inflow) else None,
            ).on_conflict_do_update(
                index_elements=["ticker", "date"],
                set_={
                    "close": stmt.excluded.close,
                    "pct": stmt.excluded.pct,
                    "volume": stmt.excluded.volume,
                    "amount": stmt.excluded.amount,
                    "net_inflow": stmt.excluded.net_inflow,
                },
            )
            db.execute(stmt)

        db.commit()
        print("ETL rows =", len(out))
    finally:
        db.close()

if __name__ == "__main__":
    main()
