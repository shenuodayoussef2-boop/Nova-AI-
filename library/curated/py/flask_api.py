# API بسيطة بـ Flask: CRUD كامل على قائمة في الذاكرة + تحقق + أخطاء JSON
from flask import Flask, request, jsonify, abort

app = Flask(__name__)
ITEMS = []
NEXT_ID = 1


def item_or_404(item_id):
    for it in ITEMS:
        if it["id"] == item_id:
            return it
    abort(404, description="العنصر غير موجود")


@app.get("/items")
def list_items():
    q = request.args.get("q", "").strip()
    data = [i for i in ITEMS if q in i["name"]] if q else ITEMS
    return jsonify({"count": len(data), "items": data})


@app.post("/items")
def create_item():
    global NEXT_ID
    body = request.get_json(silent=True) or {}
    name = str(body.get("name", "")).strip()
    if not name:
        return jsonify({"error": "الاسم مطلوب"}), 400
    item = {"id": NEXT_ID, "name": name, "done": bool(body.get("done", False))}
    NEXT_ID += 1
    ITEMS.append(item)
    return jsonify(item), 201


@app.put("/items/<int:item_id>")
def update_item(item_id):
    item = item_or_404(item_id)
    body = request.get_json(silent=True) or {}
    item["name"] = str(body.get("name", item["name"])).strip() or item["name"]
    item["done"] = bool(body.get("done", item["done"]))
    return jsonify(item)


@app.delete("/items/<int:item_id>")
def delete_item(item_id):
    item = item_or_404(item_id)
    ITEMS.remove(item)
    return "", 204


if __name__ == "__main__":
    app.run(debug=True)
