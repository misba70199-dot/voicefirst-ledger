"""Customer API schemas."""

import uuid
from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class CustomerBase(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def name_must_not_be_blank(cls, value: str) -> str:
        stripped = value.strip()
        if not stripped:
            raise ValueError("name must not be blank or whitespace")
        return stripped

    @field_validator("phone")
    @classmethod
    def phone_must_not_be_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class CustomerCreate(CustomerBase):
    """Schema used for customer creation."""


class CustomerUpdate(BaseModel):
    """Schema used for partial customer updates (PUT)."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    phone: str | None = Field(default=None, max_length=20)

    @field_validator("name")
    @classmethod
    def name_must_not_be_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        if not stripped:
            raise ValueError("name must not be blank or whitespace")
        return stripped

    @field_validator("phone")
    @classmethod
    def phone_must_not_be_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        stripped = value.strip()
        return stripped or None


class CustomerResponse(BaseModel):
    """Customer API response schema."""

    id: uuid.UUID
    name: str
    phone: str | None
    created_at: datetime
    updated_at: datetime
    outstanding_balance: int = 0


class CustomerListResponse(BaseModel):
    """Paginated customer list response."""

    items: list[CustomerResponse]
    total: int
    limit: int
    offset: int
