from knotzero.vision.reader import align, classify_ascher


def test_alignment_tolerates_an_extra_strand():
    record = ["W", "KB", "BL", "AB", "W"]
    read = ["W", "KB", "GG", "BL", "AB", "W"]  # una cuerda extra leída
    matches, pairs = align(read, record)
    assert matches == 5
    assert len(pairs) <= len(read)


def test_twisted_cord_matches_either_color():
    matches, _ = align(["W", "KB"], ["W:KB", "W:KB"])
    assert matches == 2


def test_color_rules_on_cielab():
    assert classify_ascher((222, 128, 130)) == "W"     # blanco
    assert classify_ascher((145, 130, 108)) == "BL"    # azul
    assert classify_ascher((165, 136, 137)) == "AB"    # marrón claro
    assert classify_ascher((110, 136, 137)) == "KB"    # marrón oscuro
