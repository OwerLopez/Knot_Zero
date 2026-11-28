from knotzero.ai.guard import check, numbers_in


def test_numbers_are_parsed_in_spanish_formats():
    vals = [v for _, v in numbers_in("bloques de 2.000 y 1 880; puntaje 0,859 y 94 %")]
    assert vals == [2000.0, 1880.0, 0.859, 94.0]


def test_invented_numbers_are_flagged():
    evidence = "Bloque 1 = (944 + 681) + 518; puntaje 0.859; estabilidad 0.94"
    rep = check("QU0477 suma 944 + 681 con puntaje 0.86 y estabilidad 94 %", evidence)
    assert rep.ok, rep.unverified
    bad = check("QU0477 suma 1500 y su p es 0.0001", evidence)
    assert not bad.ok
    assert set(bad.unverified) == {"1500", "0.0001"}


def test_small_ordinals_are_allowed():
    assert check("Los dos bloques y el paso 3", "nada numérico").ok


def test_swapped_block_values_are_caught():
    from knotzero.ai.guard import check_roles

    facts = {"A1": 800, "B1": 700, "A2": 800, "B2": 580, "C1": 500, "C2": 500}
    assert check_roles("A1 = 800 y B1 = 700", facts) == []
    wrong = check_roles("A₁ = 700 y B₁ = 800", facts)
    assert len(wrong) == 2
