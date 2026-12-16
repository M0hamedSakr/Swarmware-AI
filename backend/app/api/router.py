from fastapi import APIRouter

from app.api.routes.health import router as health_router
from app.api.routes.analytics import router as analytics_router
from app.api.routes.optimization import router as optimization_router
from app.api.routes.pathfinding import router as pathfinding_router
from app.api.routes.simulation import router as simulation_router
from app.api.routes.tasks import router as tasks_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(analytics_router)
api_router.include_router(pathfinding_router)
api_router.include_router(optimization_router)
api_router.include_router(simulation_router)
api_router.include_router(tasks_router)
