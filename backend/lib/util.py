from datetime import datetime, timezone


def fix_dt(doc: dict) -> dict:
    """Motor returns naive UTC datetimes; make them aware so they serialise with an offset."""
    for k, v in list(doc.items()):
        if isinstance(v, datetime) and v.tzinfo is None:
            doc[k] = v.replace(tzinfo=timezone.utc)
    doc.pop("_id", None)
    return doc
