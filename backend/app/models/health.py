from datetime import datetime
from pydantic import BaseModel


class HealthResponse(BaseModel):
    """Schema returned by the health-check endpoint."""

    status: str
    service: str
    version: str
    environment: str
    timestamp: datetime
