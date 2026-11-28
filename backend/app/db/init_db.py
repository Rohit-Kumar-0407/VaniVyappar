"""Seed data for a sample grocery wholesaler (deliberately ambiguous names/variants)."""

import uuid
from decimal import Decimal

from app import models
from app.core.security import hash_pin
from app.db.base import Base
from app.db.session import SessionLocal, engine

SEED_BUSINESS_ID = uuid.UUID("11111111-1111-1111-1111-111111111111")


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # Only seed if empty
        if db.query(models.Business).first():
            return

        business = models.Business(
            id=SEED_BUSINESS_ID,
            business_id=SEED_BUSINESS_ID,
            name="Kirana Wholesalers",
            timezone="Asia/Kolkata",
            settings={},
        )
        db.add(business)

        user = models.User(
            id=uuid.uuid4(),
            business_id=SEED_BUSINESS_ID,
            name="Owner",
            phone="9999999999",
            pin_hash=hash_pin("1234"),
            role="owner",
            active=True,
        )
        db.add(user)

        # Products with deliberately ambiguous names and variants
        products = [
            models.Product(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Cooking Oil",
                aliases=["cooking oil", "refined oil", "tel"],
                name_key="cooking_oil",
                variant="1L",
                brand="Fortune",
                base_unit="packet",
                sku="OIL-1L",
                reorder_level=Decimal("10"),
            ),
            models.Product(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Cooking Oil",
                aliases=["cooking oil", "refined oil", "tel"],
                name_key="cooking_oil",
                variant="5L",
                brand="Fortune",
                base_unit="packet",
                sku="OIL-5L",
                reorder_level=Decimal("5"),
            ),
            models.Product(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Rice",
                aliases=["chawal", "basmati"],
                name_key="rice",
                variant="5kg",
                brand="India Gate",
                base_unit="kg",
                sku="RICE-5KG",
                reorder_level=Decimal("20"),
            ),
            models.Product(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Sugar",
                aliases=["chini"],
                name_key="sugar",
                variant="1kg",
                brand="",
                base_unit="kg",
                sku="SUGAR-1KG",
                reorder_level=Decimal("10"),
            ),
        ]
        for p in products:
            db.add(p)
            db.add(
                models.ProductUnit(
                    id=uuid.uuid4(),
                    business_id=SEED_BUSINESS_ID,
                    product_id=p.id,
                    unit="carton",
                    factor_to_base=Decimal("10"),
                )
            )
            db.add(
                models.ProductUnit(
                    id=uuid.uuid4(),
                    business_id=SEED_BUSINESS_ID,
                    product_id=p.id,
                    unit="dozen",
                    factor_to_base=Decimal("12"),
                )
            )
            db.add(
                models.ProductUnit(
                    id=uuid.uuid4(),
                    business_id=SEED_BUSINESS_ID,
                    product_id=p.id,
                    unit="packet",
                    factor_to_base=Decimal("1"),
                )
            )

        # Customers with deliberately ambiguous names
        customers = [
            models.Customer(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Rahul Traders",
                aliases=["rahul traders", "rahul bhai"],
                name_key="rahul_traders",
                phone="9876543210",
                notes="",
            ),
            models.Customer(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                name="Rahul Trading Co.",
                aliases=["rahul trading co", "rahul company"],
                name_key="rahul_trading_co",
                phone="9876543211",
                notes="",
            ),
        ]
        for c in customers:
            db.add(c)

        # Inventory
        db.add(
            models.Inventory(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                product_id=products[0].id,  # oil 1L
                on_hand=Decimal("100"),
                reserved=Decimal("0"),
            )
        )
        db.add(
            models.Inventory(
                id=uuid.uuid4(),
                business_id=SEED_BUSINESS_ID,
                product_id=products[1].id,  # oil 5L
                on_hand=Decimal("20"),
                reserved=Decimal("0"),
            )
        )

        db.commit()
    finally:
        db.close()
