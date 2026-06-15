from fastapi import APIRouter, HTTPException

from app.models import IntrospectRequest, IntrospectResponse, ProjectMetadata, ScanProjectRequest
from app.services.django_scanner import scan_django_project
from app.services.introspection import detect_engine, introspect_database

router = APIRouter()


@router.post("/introspect", response_model=IntrospectResponse)
async def introspect(request: IntrospectRequest):
    try:
        engine = detect_engine(request.connection_string)
        schema = await introspect_database(request.connection_string)
        return IntrospectResponse(
            db_schema=schema,
            database_engine=engine if engine in ("postgresql", "sqlite") else "unknown",
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to introspect database: {exc}") from exc


@router.post("/scan-project", response_model=ProjectMetadata)
async def scan_project(request: ScanProjectRequest):
    try:
        return await scan_django_project(request.project_path)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Failed to scan project: {exc}") from exc
