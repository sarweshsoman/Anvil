from __future__ import annotations

import ast
import difflib
import re
from typing import Any

from app.models import DatabaseSchema, MergeCodegenResponse, WorkflowGraph
from app.services.codegen import generate_django_project

PATCHABLE_FILES = ("api/serializers.py", "api/views.py", "api/urls.py", "serializers.py", "views.py", "urls.py")


def _find_class_node(tree: ast.Module, class_name: str) -> ast.ClassDef | None:
    for node in tree.body:
        if isinstance(node, ast.ClassDef) and node.name == class_name:
            return node
    return None


def _replace_or_append_class(existing_source: str, class_name: str, new_class_source: str) -> str:
    try:
        tree = ast.parse(existing_source)
    except SyntaxError:
        return existing_source.rstrip() + "\n\n" + new_class_source + "\n"

    new_tree = ast.parse(new_class_source)
    new_class = next((n for n in new_tree.body if isinstance(n, ast.ClassDef)), None)
    if not new_class:
        return existing_source

    existing_class = _find_class_node(tree, class_name)
    if existing_class:
        lines = existing_source.splitlines(keepends=True)
        start = existing_class.lineno - 1
        end = existing_class.end_lineno or existing_class.lineno
        replacement = ast.unparse(new_class) + "\n\n"
        return "".join(lines[:start]) + replacement + "".join(lines[end:])
    return existing_source.rstrip() + "\n\n" + ast.unparse(new_class) + "\n"


def _merge_urls(existing: str, generated: str) -> str:
    reg_pattern = re.compile(r"router\.register\(\s*r?['\"]([^'\"]+)['\"]\s*,\s*(\w+)")
    existing_regs = {m.group(1): m.group(0) for m in reg_pattern.finditer(existing)}
    generated_regs = {m.group(1): m.group(0) for m in reg_pattern.finditer(generated)}

    if not existing.strip():
        return generated

    result = existing
    for route, reg_line in generated_regs.items():
        if route not in existing_regs:
            if "urlpatterns" in result:
                result = result.replace(
                    "urlpatterns = [",
                    f"{reg_line}\n\nurlpatterns = [",
                )
            else:
                result = result.rstrip() + "\n" + reg_line + "\n"
        else:
            result = result.replace(existing_regs[route], reg_line)

    return result


def _extract_classes(source: str) -> dict[str, str]:
    classes: dict[str, str] = {}
    try:
        tree = ast.parse(source)
    except SyntaxError:
        return classes
    for node in tree.body:
        if isinstance(node, ast.ClassDef):
            classes[node.name] = ast.unparse(node)
    return classes


def _resolve_existing_key(existing_files: dict[str, str], suffix: str) -> str | None:
    for key in existing_files:
        if key.endswith(suffix):
            return key
    return None


def merge_django_project(
    schema: DatabaseSchema,
    workflow: WorkflowGraph,
    project_name: str,
    existing_files: dict[str, str],
) -> MergeCodegenResponse:
    generated = generate_django_project(schema, workflow, project_name)
    merged: dict[str, str] = dict(existing_files)
    diff: dict[str, list[str]] = {}

    class_files = [
        ("api/serializers.py", "serializers.py"),
        ("api/views.py", "views.py"),
    ]

    for gen_key, suffix in class_files:
        if gen_key not in generated:
            continue
        existing_key = _resolve_existing_key(existing_files, suffix)
        if not existing_key:
            merged[gen_key] = generated[gen_key]
            continue

        existing_content = existing_files[existing_key]
        gen_classes = _extract_classes(generated[gen_key])
        result = existing_content
        for class_name, class_src in gen_classes.items():
            result = _replace_or_append_class(result, class_name, class_src)
        merged[existing_key] = result
        diff[existing_key] = list(
            difflib.unified_diff(
                existing_content.splitlines(),
                result.splitlines(),
                fromfile=f"a/{existing_key}",
                tofile=f"b/{existing_key}",
                lineterm="",
            )
        )

    urls_gen = generated.get("api/urls.py", "")
    urls_key = _resolve_existing_key(existing_files, "urls.py")
    if urls_key and urls_gen:
        existing_urls = existing_files[urls_key]
        merged_urls = _merge_urls(existing_urls, urls_gen)
        merged[urls_key] = merged_urls
        diff[urls_key] = list(
            difflib.unified_diff(
                existing_urls.splitlines(),
                merged_urls.splitlines(),
                fromfile=f"a/{urls_key}",
                tofile=f"b/{urls_key}",
                lineterm="",
            )
        )

    for path, content in generated.items():
        if path not in merged and path.startswith("api/"):
            rel = path.replace("api/", "")
            if not _resolve_existing_key(existing_files, rel):
                merged[path] = content

    return MergeCodegenResponse(files=merged, diff=diff)
