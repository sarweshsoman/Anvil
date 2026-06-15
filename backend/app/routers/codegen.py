from fastapi import APIRouter, HTTPException

from app.models import CodegenRequest, CodegenResponse, MergeCodegenRequest, MergeCodegenResponse
from app.services.codegen import generate_django_project
from app.services.merge_codegen import merge_django_project

router = APIRouter()


@router.post("/django", response_model=CodegenResponse)
async def codegen_django(request: CodegenRequest):
    try:
        files = generate_django_project(
            request.db_schema,
            request.workflow,
            request.project_name,
            database_engine=request.database_engine,
            database_config=request.database_config,
        )
        return CodegenResponse(files=files)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Code generation failed: {exc}") from exc


@router.post("/django/merge", response_model=MergeCodegenResponse)
async def codegen_django_merge(request: MergeCodegenRequest):
    try:
        return merge_django_project(
            request.db_schema,
            request.workflow,
            request.project_name,
            request.existing_files,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Merge codegen failed: {exc}") from exc
