"""Asistente con RAG correctivo (CRAG) y guardia numérica, sobre Gemini.

Flujo (inspirado en Corrective RAG, Yan et al., 2024):
  1. Recuperación híbrida: TF-IDF + embeddings de Gemini (si hay clave), más la ficha del
     candidato consultado (hechos del motor).
  2. Evaluación: Gemini califica cada fragmento como relevante / ambiguo / irrelevante.
  3. Corrección: si nada es relevante, reescribe la consulta y recupera de nuevo; si aún no
     hay evidencia, responde que no la hay (nunca inventa).
  4. Generación con citas [n] usando sólo la evidencia aceptada.
  5. Guardia numérica: toda cifra de la respuesta debe existir en la evidencia; si no, se
     regenera una vez señalando las cifras inválidas y, si persisten, se marcan.
"""
from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass, field
from functools import lru_cache

import httpx
import numpy as np

from knotzero.ai.guard import check, check_roles
from knotzero.ai.knowledge import Chunk, build_chunks
from knotzero.config import PATHS

log = logging.getLogger(__name__)

SYSTEM = """Eres el asistente científico de KnotZero, un proyecto que busca la estructura del
Quipu de Huánuco (1549) en quipus arqueológicos. Reglas estrictas:
- Responde en español, claro y breve (máx. 180 palabras). Tu público mezcla historiadores,
  arqueólogos y personas sin formación técnica: explica cada término estadístico en palabras
  sencillas la primera vez que lo uses. No saludes ni te dirijas a un "jurado".
- Usa SOLO la evidencia numerada. Cita cada afirmación con [n].
- NUNCA escribas un número que no aparezca literalmente en la evidencia.
- Una coincidencia es evidencia de estructura compatible, no una traducción del quipu.
- Nunca digas que se «descarta» o «demuestra» algo: un valor p pequeño sólo indica que el azar
  rara vez produce un parecido igual; dilo así.
- Si la evidencia no alcanza, dilo explícitamente."""


def load_env() -> None:
    env = PATHS.root / ".env"
    if not env.exists():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


@dataclass
class Answer:
    question: str
    answer: str
    citations: list[dict]
    guard: dict
    trace: list[str] = field(default_factory=list)
    model: str | None = None

    def to_dict(self) -> dict:
        return self.__dict__


class Assistant:
    def __init__(self, retrieval: bool = True, model: str | None = None) -> None:
        load_env()
        self.model = model or os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")
        self.fallback_models = ["gemini-3.8-flash", "gemini-3.7-flash", "gemini-3.6-flash", "gemini-3.5-flash",
                                "gemini-3.5-flash-lite", "gemini-2.5-flash"]
        self.embed_model = os.environ.get("GEMINI_EMBED_MODEL", "gemini-embedding-001")
        key = os.environ.get("GEMINI_API_KEY")
        self.client = None
        if key:
            from google import genai
            from google.genai import types

            if retrieval:
                self.client = genai.Client(api_key=key)
            else:
                self.fallback_models = ["gemini-3.5-flash-lite", os.environ.get("GEMINI_MODEL", "gemini-3.8-flash")]
                self.client = genai.Client(api_key=key, http_options=types.HttpOptions(
                    timeout=18_000, retry_options=types.HttpRetryOptions(attempts=1)))
        if retrieval:
            self.chunks = build_chunks()
            self._tfidf()
            self.dense = self._dense_index() if self.client else None

    # ------------------------------------------------------------------ recuperación
    def _tfidf(self) -> None:
        from sklearn.feature_extraction.text import TfidfVectorizer

        self.vec = TfidfVectorizer(strip_accents="unicode", lowercase=True, ngram_range=(1, 2),
                                   sublinear_tf=True)
        self.tf = self.vec.fit_transform([c.text for c in self.chunks])

    def _embed(self, texts: list[str], task: str) -> np.ndarray:
        from google.genai import types

        out = []
        for i in range(0, len(texts), 64):
            r = self.client.models.embed_content(
                model=self.embed_model, contents=texts[i:i + 64],
                config=types.EmbedContentConfig(task_type=task, output_dimensionality=768))
            out += [e.values for e in r.embeddings]
        m = np.array(out, dtype=np.float32)
        return m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-9)

    def _dense_index(self) -> np.ndarray | None:
        cache = PATHS.data / "rag_embeddings.npz"
        ids = np.array([c.id for c in self.chunks])
        if cache.exists():
            z = np.load(cache, allow_pickle=False)
            if z["ids"].shape == ids.shape and (z["ids"] == ids).all():
                return z["emb"]
        try:
            emb = self._embed([c.text for c in self.chunks], "RETRIEVAL_DOCUMENT")
        except Exception as e:  # sin red o cuota: degradamos a TF-IDF
            log.warning("embeddings no disponibles (%s); sólo TF-IDF", e)
            return None
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.savez(cache, ids=ids, emb=emb)
        return emb

    def retrieve(self, query: str, k: int = 6, ficha_id: str | None = None) -> list[Chunk]:
        s = (self.tf @ self.vec.transform([query]).T).toarray().ravel()
        s = s / (s.max() + 1e-9)
        if self.dense is not None:
            try:
                q = self._embed([query], "RETRIEVAL_QUERY")[0]
                d = self.dense @ q
                s = 0.4 * s + 0.6 * (d - d.min()) / (d.max() - d.min() + 1e-9)
            except Exception as e:
                log.warning("consulta densa falló (%s)", e)
        order = list(np.argsort(-s)[:k])
        picked = [self.chunks[i] for i in order]
        if ficha_id:
            fact = next((c for c in self.chunks if c.id == f"motor:{ficha_id}"), None)
            if fact and fact not in picked:
                picked.insert(0, fact)
        return picked

    def _facts(self, ficha_id: str | None) -> dict[str, float | None]:
        """Sumas por rol según el motor (para la guardia de roles)."""
        if not ficha_id:
            return {}
        import json as _json

        res = PATHS.artifacts / "results.json"
        if not res.exists():
            return {}
        for c in _json.loads(res.read_text(encoding="utf-8"))["candidates"]:
            if c["ficha_id"] == ficha_id:
                return dict(c["hit"]["known_sums"])
        return {}

    # ------------------------------------------------------------------ LLM
    def generate(self, prompt: str, json_mode: bool = False, temperature: float = 0.2) -> str:
        from google.genai import errors, types

        cfg = types.GenerateContentConfig(
            system_instruction=SYSTEM, temperature=temperature,
            response_mime_type="application/json" if json_mode else "text/plain")
        for model in dict.fromkeys([self.model, *self.fallback_models]):
            try:
                out = self.client.models.generate_content(model=model, contents=prompt, config=cfg).text or ""
                self.model = model  # recuerda el primero que funcione
                return out
            except httpx.TimeoutException:
                log.warning("modelo %s agotó el tiempo de espera", model)
            except (errors.ClientError, errors.ServerError) as e:
                # 404: modelo retirado · 429: cuota · 5xx: saturado -> siguiente modelo
                if getattr(e, "code", None) not in (404, 429, 500, 503):
                    raise
                log.warning("modelo %s no disponible (%s); probando el siguiente", model, getattr(e, "code", "?"))
        raise RuntimeError("ningún modelo Gemini disponible para esta clave")

    def _grade(self, question: str, chunks: list[Chunk]) -> list[str]:
        listing = "\n".join(f"[{i}] {c.text[:600]}" for i, c in enumerate(chunks))
        raw = self.generate(
            "Califica la relevancia de cada fragmento para responder la pregunta. Devuelve JSON "
            '{"grades": ["relevante"|"ambiguo"|"irrelevante", ...]} en el mismo orden.\n'
            f"Pregunta: {question}\n{listing}", json_mode=True, temperature=0.0)
        try:
            grades = json.loads(raw)["grades"]
            return [g if g in ("relevante", "ambiguo", "irrelevante") else "ambiguo" for g in grades][:len(chunks)]
        except (json.JSONDecodeError, KeyError, TypeError):
            return ["ambiguo"] * len(chunks)

    def ask(self, question: str, ficha_id: str | None = None,
            history: list[dict] | None = None) -> Answer:
        trace: list[str] = []
        turns = [t for t in (history or []) if t.get("role") in ("user", "assistant") and t.get("content")][-6:]
        convo = "\n".join(f"{'Usuario' if t['role'] == 'user' else 'Asistente'}: {str(t['content'])[:700]}"
                          for t in turns)
        # para preguntas de seguimiento ("¿y el segundo?") la búsqueda usa también el turno anterior
        last_user = next((str(t["content"]) for t in reversed(turns) if t["role"] == "user"), "")
        search_q = f"{last_user[:200]} {question}".strip() if last_user else question
        if self.client is None:
            return Answer(question, "El asistente necesita GEMINI_API_KEY en el archivo .env.", [], {"ok": True},
                          ["sin clave"], None)
        chunks = self.retrieve(search_q, ficha_id=ficha_id)
        grades = self._grade(question, chunks)
        trace.append("evaluación: " + ", ".join(grades))
        keep = [c for c, g in zip(chunks, grades, strict=False) if g != "irrelevante"]
        if not any(g == "relevante" for g in grades):
            rewritten = self.generate(f"Reescribe esta pregunta como consulta de búsqueda concisa: {question}",
                                  temperature=0.0).strip()[:200]
            trace.append(f"corrección: consulta reescrita -> {rewritten!r}")
            extra = self.retrieve(rewritten, ficha_id=ficha_id)
            g2 = self._grade(question, extra)
            keep = [c for c, g in zip(extra, g2, strict=False) if g != "irrelevante"]
            trace.append("re-evaluación: " + ", ".join(g2))
        if not keep:
            return Answer(question, "No encontré evidencia suficiente en las fuentes para responder.", [],
                          {"ok": True, "checked": 0}, trace, self.model)

        evidence = "\n\n".join(f"[{i + 1}] ({c.source}, {c.locator}) {c.text}" for i, c in enumerate(keep))
        context = ("Conversación previa (sólo para entender a qué se refiere la pregunta; no es evidencia):\n"
                   f"{convo}\n\n") if convo else ""
        prompt = f"{context}Evidencia:\n{evidence}\n\nPregunta: {question}"
        answer = self.generate(prompt)
        rep = check(answer, evidence + " " + question)
        if not rep.ok:
            trace.append(f"guardia: cifras no verificadas {rep.unverified}; regenerando")
            answer = self.generate(prompt + "\n\nTu respuesta anterior usó cifras que NO están en la evidencia: "
                               f"{', '.join(rep.unverified)}. Reescribe sin ellas.")
            rep = check(answer, evidence + " " + question)
            for bad in rep.unverified:
                answer = answer.replace(bad, "[cifra no verificada]")
        facts = self._facts(ficha_id)
        wrong_roles = check_roles(answer, facts) if facts else []
        if wrong_roles:
            trace.append(f"guardia de roles: cifras asignadas al bloque equivocado {wrong_roles}; regenerando")
            answer = self.generate(prompt + "\n\nAsignaste cifras al bloque equivocado: "
                               f"{', '.join(wrong_roles)}. Usa exactamente los valores del motor.")
            wrong_roles = check_roles(answer, facts)
            for w in wrong_roles:
                answer += f"\n[Advertencia de la guardia: {w}]"
        rep.unverified += wrong_roles
        trace.append(f"guardia: {rep.checked} cifras revisadas, {len(rep.unverified)} sin verificar")
        cites = [{"n": i + 1, "source": c.source, "locator": c.locator, "url": c.url} for i, c in enumerate(keep)]
        return Answer(question, answer.strip(), cites, rep.to_dict(), trace, self.model)


@lru_cache(maxsize=1)
def get_assistant() -> Assistant:
    return Assistant()
