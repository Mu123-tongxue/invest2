from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc
from datetime import datetime, timedelta

from ..db import get_db
from ..models import ETFDaily, ETFMaster

router = APIRouter(prefix="/api/etf", tags=["etf"])

@router.get("/{ticker}/profile")
def profile(ticker: str, market: str = Query("CN"), db: Session = Depends(get_db)):
    m = db.query(ETFMaster).filter(ETFMaster.ticker == ticker).first()
    last = db.query(ETFDaily).filter(ETFDaily.ticker == ticker).order_by(desc(ETFDaily.date)).first()
    return {
        "ticker": ticker,
        "name": m.name if m else ticker,
        "market": market,
        "latest": {
            "date": last.date.isoformat() if last else None,
            "close": last.close if last else None,
            "pct": last.pct if last else None,
            "amount": last.amount if last else None,
            "net_inflow": last.net_inflow if last else None,
        }
    }

@router.get("/{ticker}/timeseries")
def timeseries(ticker: str, end: str, range: str = Query("1y"), market: str = Query("CN"), db: Session = Depends(get_db)):
    end_dt = datetime.strptime(end, "%Y-%m-%d").date()
    days = 365 if range == "1y" else 90
    start_dt = end_dt - timedelta(days=days)

    rows = (
        db.query(ETFDaily)
        .filter(ETFDaily.ticker == ticker, ETFDaily.date >= start_dt, ETFDaily.date <= end_dt)
        .order_by(ETFDaily.date.asc())
        .all()
    )
    return {"ticker": ticker, "end": end, "range": range, "series": [{"date": r.date.isoformat(), "close": r.close} for r in rows]}
