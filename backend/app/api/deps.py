"""FastAPI dependencies.

Routers depend on the database session directly via
``Depends(app.database.session.get_db)``. This module re-exports it so routes
have a single, stable import location.
"""

from app.database.session import get_db

__all__ = ["get_db"]
