import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .db import engine
from .models import Base
from .routes.market import router as market_router
from .routes.etf import router as etf_router

app = FastAPI(title="ETF Dashboard API")

Base.metadata.create_all(bind=engine)

origins = os.getenv("CORS_ORIGINS", "*").split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(market_router)
app.include_router(etf_router)

@app.get("/api/health")
def health():
    return {"ok": True}
