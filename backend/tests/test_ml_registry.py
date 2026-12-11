from app.ml.registry import get_model, list_models


def test_ml_registry_lists_mineregen_rf():
    models = list_models()
    assert len(models) == 1
    m = get_model("mineregen-rf-v1")
    assert m is not None
    assert m["module"] == "mineregen"
    assert m["deployment_status"] == "BLOCKED"
    assert m["evidence_class"] == "MODELLED"
    assert get_model("nonexistent") is None
