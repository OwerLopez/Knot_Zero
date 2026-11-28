"""Guardia numérica: ningún número puede aparecer en una respuesta si no está en la evidencia.

Los modelos de lenguaje inventan cifras con facilidad. Aquí cada número de la respuesta se
normaliza y se busca en el contexto entregado (resultados del motor + documentos citados).
Si alguno no aparece, la respuesta se rechaza o se regenera con la lista de cifras no
verificadas. Tolerancia: redondeos de 2–3 decimales y años/ordinales del propio contexto.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# miles agrupados (1 880 · 1.880 · 1,880) sólo si no empiezan con 0, para no confundir 0.859
_THOUSANDS = r"[-+]?[1-9]\d{0,2}(?:[ .,]\d{3})+"
_NUM = re.compile(rf"(?<![\w.])(?:{_THOUSANDS}(?:[.,]\d+)?|[-+]?\d+(?:[.,]\d+)?)(?![\w])")


def _norm(token: str) -> float | None:
    t = token.strip().replace(" ", " ")
    # 1 880 / 1.880 / 1,880 como miles; 0,941 / 0.941 como decimales
    if re.fullmatch(_THOUSANDS, t):
        t = re.sub(r"[ .,]", "", t)
    t = t.replace(",", ".")
    try:
        return float(t)
    except ValueError:
        return None


def numbers_in(text: str) -> list[tuple[str, float]]:
    out = []
    for m in _NUM.finditer(text):
        v = _norm(m.group(0))
        if v is not None:
            out.append((m.group(0), v))
    return out


@dataclass
class GuardReport:
    checked: int = 0
    verified: list[str] = field(default_factory=list)
    unverified: list[str] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.unverified

    def to_dict(self) -> dict:
        return {"ok": self.ok, "checked": self.checked, "verified": self.verified,
                "unverified": self.unverified}


def check(answer: str, evidence: str, trivial: int = 10) -> GuardReport:
    """Verifica cada número de `answer` contra `evidence`.

    Enteros pequeños (≤ `trivial`, p. ej. 'dos bloques', 'paso 3') se aceptan; todo lo demás
    debe coincidir con un número de la evidencia (o con su redondeo a 1–3 decimales, o %).
    """
    pool = {round(v, 6) for _, v in numbers_in(evidence)}
    rounded = set()
    for v in pool:
        for d in (0, 1, 2, 3):
            rounded.add(round(v, d))
            rounded.add(round(v * 100, d))  # 0.94 -> 94 %
    rep = GuardReport()
    for raw, v in numbers_in(answer):
        rep.checked += 1
        if (abs(v) <= trivial and float(v).is_integer()) or round(v, 6) in pool or v in rounded:
            rep.verified.append(raw)
        else:
            rep.unverified.append(raw)
    return rep


_ROLE = re.compile(r"(?<![A-Za-z0-9])([AB][12₁₂]|C[12₁₂])(?![0-9])\s*(?:=|:|es|suma|vale)?\s*\(?\s*(\d[\d\s.,]*)")
_SUB = str.maketrans("₁₂", "12")


def check_roles(answer: str, facts: dict[str, float | None]) -> list[str]:
    """Cifras atribuidas a un rol (A1, B1, A2, B2, C1, C2) que no coinciden con el motor.

    La guardia general sólo verifica que una cifra exista en la evidencia; esta verifica que
    esté asignada al rol correcto (p. ej. detecta '800' y '700' intercambiados entre bloques).
    """
    wrong = []
    for m in _ROLE.finditer(answer):
        role = m.group(1).translate(_SUB)
        v = _norm(m.group(2).strip().rstrip(".,"))
        expected = facts.get(role)
        if v is None or expected is None:
            continue
        if abs(v - expected) > 1e-6 * max(1.0, abs(expected)):
            wrong.append(f"{role}={m.group(2).strip()} (motor: {expected:g})")
    return wrong
