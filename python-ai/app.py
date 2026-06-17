"""
AcaRAG Pro — FastAPI Backend  v3.0 (CacheAG Edition)
------------------------------------------------------
Endpoints:
  GET  /health            → liveness check
  POST /chat              → CacheAG + RAG + memory pipeline
  POST /ingest            → re-index PDFs + invalidate all cache levels
  GET  /cache/stats       → real-time cache performance metrics
  POST /cache/invalidate  → manual cache wipe

Execution flow for /chat:
  1. Validate request, assign session_id
  2. Level 1 — Exact cache check      (~0 ms if hit)
  3. Level 2 — Semantic cache check   (~80 ms if hit)
  4. Level 3 — Load conversation history (SessionMemory)
  5. Reformulate query if follow-up detected
  6. Run RAG pipeline (ChromaDB + GROQ)  ← only reached on cache miss
  7. Store result into cache
  8. Update session memory
  9. Return response

Run with:
    uvicorn app:app --host 0.0.0.0 --port 8000 --reload
"""

import os
import uuid
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Optional

# Core RAG engine — called only on cache miss
from rag import answer_question

# CacheAG — multi-level cache system
from cache.cache_manager import CacheManager

# Enhanced session memory (Level 3 — Conversation Cache)
from memory.session_memory import SessionMemory

FRONTEND_DIR = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "frontend")
)

# ---------------------------------------------------------------------------
# Module-level singletons (one instance for the lifetime of the server)
# ---------------------------------------------------------------------------
cache_manager  = CacheManager()
session_memory = SessionMemory()

app = FastAPI(
    title="AcaRAG Pro",
    description=(
        "Context-Aware Academic Assistant powered by GROQ LLM + "
        "3-Level Cache Augmented Generation (CacheAG)"
    ),
    version="3.0.0",
)

# Allow the local HTML frontend to call the API without CORS errors
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],        # Restrict to specific origins in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class ChatRequest(BaseModel):
    question:   str
    session_id: Optional[str] = None   # Client sends this on follow-ups
    # Student profile — sent by frontend after the profile setup step
    year:     Optional[str] = None   # "1" | "2" | "3" | "4"
    semester: Optional[str] = None   # "1" | "2"
    branch:   Optional[str] = None   # "CSE" | "ECE" | "EEE" | "ME" | "CIVIL" | "IT"
    name:     Optional[str] = None   # student first name (personalisation only)


class SourceCitation(BaseModel):
    document: str
    page_number: int | str


class ChatResponse(BaseModel):
    answer:    str
    sources:   list
    session_id: str
    cache_hit: Optional[str] = None   # "exact" | "semantic" | null (RAG path)


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------

@app.get("/health")
def health():
    """Liveness check. Frontend polls this to confirm the server is up."""
    return {"status": "ok", "service": "AcaRAG Pro", "version": "3.0.0 (CacheAG)"}


@app.post("/chat", response_model=ChatResponse)
def chat(req: ChatRequest):
    """
    Main CacheAG + RAG pipeline endpoint.

    Priority order:
      Cache hit (exact)    → ~0 ms   — identical query answered before
      Cache hit (semantic) → ~80 ms  — paraphrase of answered query
      RAG pipeline         → ~2200 ms — full retrieval + GROQ generation
    """
    question = req.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty.")

    # Step 1: Session management
    session_id = req.session_id or str(uuid.uuid4())

    # Build student context early — it is part of the cache key
    student_context = {
        "year":     req.year     or "",
        "semester": req.semester or "",
        "branch":   req.branch   or "",
        "name":     req.name     or "",
    }

    # ------------------------------------------------------------------
    # Steps 2+3: Cache check — Levels 1 (exact) and 2 (semantic)
    # Short-circuit: if cached, skip ChromaDB and GROQ entirely.
    # Cache key includes branch/year/semester so different student
    # profiles never share each other's cached answers.
    # ------------------------------------------------------------------
    cached = cache_manager.check(question, student_context)

    if cached is not None:
        # Cache HIT — update session memory so conversation stays coherent
        session_memory.add_turn(session_id, question, cached["answer"])
        return ChatResponse(
            answer=cached["answer"],
            sources=cached.get("sources", []),
            session_id=session_id,
            cache_hit=cached.get("cache_hit"),   # "exact" or "semantic"
        )

    # ------------------------------------------------------------------
    # Step 4: Load conversation history — Level 3 (SessionMemory)
    # ------------------------------------------------------------------
    history = session_memory.get_history(session_id)

    # ------------------------------------------------------------------
    # Step 5: Follow-up detection + query reformulation
    # If the query is a vague follow-up (e.g., "what about that rule?"),
    # SessionMemory prepends last question for anchored retrieval.
    # rag.py's own reformulation also runs inside answer_question().
    # ------------------------------------------------------------------
    effective_question = session_memory.reformulate(session_id, question)

    # ------------------------------------------------------------------
    # Step 6: Full RAG pipeline (only on cache miss)
    # ------------------------------------------------------------------
    result  = answer_question(effective_question, history, student_context)
    answer  = result.get("answer", "")
    sources = result.get("sources", [])

    # ------------------------------------------------------------------
    # Step 7: Store into cache (safety gates enforced inside store())
    # Store original question — not reformulated — as the cache key,
    # so future identical raw queries still get a hit.
    # ------------------------------------------------------------------
    cache_manager.store(question, answer, sources, student_context)

    # ------------------------------------------------------------------
    # Step 8: Update session memory with original question
    # ------------------------------------------------------------------
    session_memory.add_turn(session_id, question, answer)

    # ------------------------------------------------------------------
    # Step 9: Return (cache_hit=None signals this was a live RAG response)
    # ------------------------------------------------------------------
    return ChatResponse(
        answer=answer,
        sources=sources,
        session_id=session_id,
        cache_hit=None,
    )


@app.post("/ingest")
def ingest():
    """
    Re-index all PDFs from the dataset folder.
    Clears existing ChromaDB and rebuilds from scratch.
    Also invalidates all cache levels — mandatory when documents change.
    WARNING: This operation takes several minutes on large datasets.
    """
    try:
        from ingest import run_ingestion
        run_ingestion()
        # Cache invalidation: answers derived from old docs must be purged
        cache_manager.invalidate_all()
        return {
            "status":  "success",
            "message": "Documents indexed. Cache cleared — will rebuild from queries.",
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")


@app.get("/cache/stats")
def cache_stats():
    """
    Real-time CacheAG performance metrics.
    Use during demo to prove GROQ calls saved and latency improvement.
    """
    stats = cache_manager.get_stats()
    stats["active_sessions"] = session_memory.active_session_count()
    return stats


@app.post("/cache/invalidate")
def cache_invalidate():
    """
    Manually wipe all cache levels without re-ingesting documents.
    Useful during testing or demo resets.
    """
    cache_manager.invalidate_all()
    return {"status": "success", "message": "All cache levels cleared."}


# ---------------------------------------------------------------------------
# Serve frontend from the same FastAPI server
# ---------------------------------------------------------------------------
# This MUST be declared AFTER all API routes so API endpoints take priority.
# Students visit http://localhost:8000 in their browser — no separate server needed.
# StaticFiles with html=True serves index.html for "/" automatically.
# ---------------------------------------------------------------------------
if os.path.isdir(FRONTEND_DIR):
    app.mount("/", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
