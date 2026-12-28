// خدمة مهام: إضافة/تبديل/حذف + حفظ في ملف JSON
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;

public record TodoItem(int Id, string Text, bool Done);

public class TodoService
{
    private readonly string _path;
    private List<TodoItem> _items;

    public TodoService(string path)
    {
        _path = path;
        _items = File.Exists(path)
            ? JsonSerializer.Deserialize<List<TodoItem>>(File.ReadAllText(path)) ?? new()
            : new List<TodoItem>();
    }

    public IReadOnlyList<TodoItem> All => _items;

    public TodoItem Add(string text)
    {
        if (string.IsNullOrWhiteSpace(text)) throw new ArgumentException("النص مطلوب");
        var id = _items.Count == 0 ? 1 : _items.Max(i => i.Id) + 1;
        var item = new TodoItem(id, text.Trim(), false);
        _items.Add(item);
        Save();
        return item;
    }

    public bool Toggle(int id)
    {
        var i = _items.FindIndex(x => x.Id == id);
        if (i < 0) return false;
        _items[i] = _items[i] with { Done = !_items[i].Done };
        Save();
        return true;
    }

    public bool Remove(int id)
    {
        var removed = _items.RemoveAll(x => x.Id == id) > 0;
        if (removed) Save();
        return removed;
    }

    private void Save() => File.WriteAllText(_path, JsonSerializer.Serialize(_items));
}
