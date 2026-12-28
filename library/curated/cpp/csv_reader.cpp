// قراءة CSV وتحليل أرقام: يدعم علامات تنصيص وحساب مجموع عمود
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

std::vector<std::string> splitCsv(const std::string& line) {
    std::vector<std::string> out;
    std::string cell;
    bool quoted = false;
    for (size_t i = 0; i < line.size(); ++i) {
        char c = line[i];
        if (c == '"') { quoted = !quoted; continue; }
        if (c == ',' && !quoted) { out.push_back(cell); cell.clear(); continue; }
        cell += c;
    }
    out.push_back(cell);
    return out;
}

int main(int argc, char** argv) {
    if (argc < 3) { std::cerr << "الاستخدام: csv_reader file.csv column_index\n"; return 1; }
    std::ifstream in(argv[1]);
    if (!in) { std::cerr << "مش قادر أفتح الملف\n"; return 1; }
    int col = std::stoi(argv[2]);
    std::string line;
    bool header = true;
    double sum = 0.0;
    int rows = 0;
    while (std::getline(in, line)) {
        if (line.empty()) continue;
        if (header) { header = false; continue; }
        auto cells = splitCsv(line);
        if (col < 0 || col >= static_cast<int>(cells.size())) continue;
        try { sum += std::stod(cells[col]); ++rows; } catch (const std::exception&) {}
    }
    std::cout << "الصفوف: " << rows << " · المجموع: " << sum << "\n";
    return 0;
}
