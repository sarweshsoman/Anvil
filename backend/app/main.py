import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.routers import codegen, schema

app = FastAPI(title="API Visualizer", version="0.2.0")

cors_origins = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "tauri://localhost",
    "http://tauri.localhost",
    "https://tauri.localhost",
]
extra_origins = os.environ.get("CORS_ORIGINS", "")
if extra_origins:
    cors_origins.extend(o.strip() for o in extra_origins.split(",") if o.strip())

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(schema.router, prefix="/api/schema", tags=["schema"])
app.include_router(codegen.router, prefix="/api/codegen", tags=["codegen"])


@app.get("/api/health")
async def health():
    return {"status": "ok"}
