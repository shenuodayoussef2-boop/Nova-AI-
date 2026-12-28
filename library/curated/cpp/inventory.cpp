// مخزون بسيط: كلاس إضافة/خصم/بحث مع تحقق من الكمية
#include <iostream>
#include <stdexcept>
#include <string>
#include <unordered_map>

class Inventory {
public:
    void add(const std::string& sku, int qty) {
        if (qty <= 0) throw std::invalid_argument("الكمية لازم تكون أكبر من صفر");
        items_[sku] += qty;
    }
    bool remove(const std::string& sku, int qty) {
        auto it = items_.find(sku);
        if (it == items_.end() || it->second < qty) return false;
        it->second -= qty;
        if (it->second == 0) items_.erase(it);
        return true;
    }
    int count(const std::string& sku) const {
        auto it = items_.find(sku);
        return it == items_.end() ? 0 : it->second;
    }
private:
    std::unordered_map<std::string, int> items_;
};

int main() {
    Inventory inv;
    inv.add("TV-42", 5);
    inv.remove("TV-42", 2);
    std::cout << "TV-42: " << inv.count("TV-42") << "\n";
    return 0;
}
