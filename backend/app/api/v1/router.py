from fastapi import APIRouter

from app.api.v1.analytics import router as analytics_router
from app.api.v1.assignments import router as assignments_router
from app.api.v1.auth import router as auth_router
from app.api.v1.chat import router as chat_router
from app.api.v1.health import router as health_router
from app.api.v1.classmind import router as classmind_router
from app.api.v1.lessons import router as lessons_router
from app.api.v1.quizzes import router as quizzes_router
from app.api.v1.studio import router as studio_router
from app.api.v1.subjects import router as subjects_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(chat_router)
api_router.include_router(classmind_router)
api_router.include_router(studio_router)
api_router.include_router(subjects_router)
api_router.include_router(lessons_router)
api_router.include_router(quizzes_router)
api_router.include_router(assignments_router)
api_router.include_router(analytics_router)
