from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column
from sqlalchemy import String, Date, Float, BigInteger, PrimaryKeyConstraint

class Base(DeclarativeBase):
    pass

class ETFMaster(Base):
    __tablename__ = "etf_master"
    ticker: Mapped[str] = mapped_column(String(20), primary_key=True)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    market: Mapped[str] = mapped_column(String(10), nullable=False, default="CN")

class ETFDaily(Base):
    __tablename__ = "etf_daily"
    ticker: Mapped[str] = mapped_column(String(20), nullable=False)
    date: Mapped[object] = mapped_column(Date, nullable=False)

    close: Mapped[float | None] = mapped_column(Float, nullable=True)
    pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    volume: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    net_inflow: Mapped[float | None] = mapped_column(Float, nullable=True)

    __table_args__ = (PrimaryKeyConstraint("ticker", "date"),)
