"""pack.py: one file with every part shape, and the parts each step adds."""

from voxel.pack import model_steps, pack_model

AT = "1 4 0 0 0 1 0 0 0 1 0 0 0 1 "


def library(root):
    (root / "parts" / "s").mkdir(parents=True)
    (root / "p" / "48").mkdir(parents=True)
    (root / "LDConfig.ldr").write_text("0 !COLOUR Red CODE 4 VALUE #C91A09 EDGE #333333\n")
    (root / "parts" / "6141.dat").write_text("0 Plate  1 x  1 Round\n" + AT + "s\\6141s01.dat\n")
    (root / "parts" / "4073.dat").write_text("0 ~Moved to 6141\n" + AT + "6141.dat\n")
    (root / "parts" / "s" / "6141s01.dat").write_text("0 ~Half\n" + AT + "48\\1-4edge.dat\n")
    (root / "p" / "48" / "1-4edge.dat").write_text("0 Edge\n2 24 0 0 0 1 0 0\n")
    return root


def test_pack_holds_every_shape_and_names_what_is_missing(tmp_path):
    text, missing = pack_model(AT + "4073.dat\n" + AT + "9999.dat\n", library(tmp_path))
    for name in ("4073.dat", "6141.dat", "parts/s/6141s01.dat", "p/48/1-4edge.dat"):
        assert f"0 FILE {name}\n" in text
    assert missing == ["9999.dat"] and "9999.dat" not in text


def test_files_outside_the_library_are_never_read(tmp_path):
    (tmp_path / "secret.dat").write_text("0 secret\n")
    text, missing = pack_model(AT + "../../secret.dat\n", library(tmp_path / "ldraw"))
    assert "0 secret" not in text and missing == ["../../secret.dat"]


def test_steps_use_the_new_name_and_count_inside_sub_models(tmp_path):
    model = "0 FILE main.ldr\n" + AT + "4073.dat\n0 STEP\n" + AT + "neck.ldr\n0 FILE neck.ldr\n" + (AT + "6141.dat\n") * 2
    steps = model_steps(model, library(tmp_path))
    assert [[(p["name"], p["color"], p["count"]) for p in s] for s in steps] == [
        [("Plate 1 x 1 Round", "Red", 1)], [("Plate 1 x 1 Round", "Red", 2)]]
