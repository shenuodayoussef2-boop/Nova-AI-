<?php
// نقطة REST بسيطة: توجيه بالطريقة + JSON + أكواد حالة صح
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$id = preg_match('#^/api/items/(\d+)$#', $path, $m) ? (int) $m[1] : null;
$input = json_decode(file_get_contents('php://input') ?: '{}', true) ?: [];

$items = [
    1 => ['id' => 1, 'name' => 'مشويات مشكلة', 'price' => 240],
    2 => ['id' => 2, 'name' => 'كشري بلدي', 'price' => 65],
];

function out($data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

switch (true) {
    case $method === 'GET' && $id === null:
        out(['items' => array_values($items)]);
    case $method === 'GET' && $id !== null:
        isset($items[$id]) ? out($items[$id]) : out(['error' => 'غير موجود'], 404);
    case $method === 'POST':
        if (empty($input['name'])) out(['error' => 'الاسم مطلوب'], 422);
        $newId = max(array_keys($items)) + 1;
        $items[$newId] = ['id' => $newId, 'name' => $input['name'], 'price' => (int) ($input['price'] ?? 0)];
        out($items[$newId], 201);
    case $method === 'DELETE' && $id !== null:
        isset($items[$id]) ? out(['ok' => true]) : out(['error' => 'غير موجود'], 404);
    default:
        out(['error' => 'الطريقة غير مدعومة'], 405);
}
