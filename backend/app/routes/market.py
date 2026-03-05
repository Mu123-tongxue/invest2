from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc
from ..db import get_db
from ..models import ETFDaily

router = APIRouter(prefix="/api/market", tags=["market"])

@router.get("/asof")
def asof(market: str = Query("CN"), db: Session = Depends(get_db)):
    d = db.query(func.max(ETFDaily.date)).scalar()
    return {"market": market, "prev_trade_day": d.isoformat() if d else None}

@router.get("/etf/overview")
def etf_overview(date: str, market: str = Query("CN"), db: Session = Depends(get_db)):
    rows = db.query(ETFDaily).filter(ETFDaily.date == date).all()
    if not rows:
        return {"date": date, "upRatio": None, "totalAmountYi": None, "totalInflowYi": None, "volPctile": None}

    up = sum(1 for r in rows if (r.pct or 0) > 0)
    total = len(rows)

    total_amount_yi = sum((r.amount or 0) for r in rows) / 1e8
    total_inflow_yi = sum((r.net_inflow or 0) for r in rows) / 1e8

    return {
        "date": date,
        "upRatio": up / total if total else None,
        "totalAmountYi": total_amount_yi,
        "totalInflowYi": total_inflow_yi,
        "volPctile": None,
    }

@router.get("/etf/rankings")
def etf_rankings(date: str, type: str = Query("inflow"), market: str = Query("CN"), db: Session = Depends(get_db)):
    q = db.query(ETFDaily).filter(ETFDaily.date == date)
    if type == "inflow":
        q = q.order_by(desc(ETFDaily.net_inflow))
    elif type == "gainers":
        q = q.order_by(desc(ETFDaily.pct))
    elif type == "amount":
        q = q.order_by(desc(ETFDaily.amount))

    rows = q.limit(50).all()
    return [{"ticker": r.ticker, "inflow": r.net_inflow, "pct": r.pct, "amount": r.amount} for r in rows]
