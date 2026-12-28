<?php
// فورم تواصل: تحقق + هوني بوت + إرسال إيميل + رد JSON
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'POST فقط'], JSON_UNESCAPED_UNICODE);
    exit;
}

$name = trim((string) ($_POST['name'] ?? ''));
$email = trim((string) ($_POST['email'] ?? ''));
$message = trim((string) ($_POST['message'] ?? ''));
$honey = trim((string) ($_POST['website'] ?? '')); // حقل مخفي — لو اتملى يبقى بوت

$errors = [];
if ($name === '') $errors[] = 'الاسم مطلوب';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) $errors[] = 'البريد غير صحيح';
if (mb_strlen($message) < 10) $errors[] = 'الرسالة قصيرة جدًا';
if ($honey !== '') $errors[] = 'محاولة غير مسموحة';

if ($errors) {
    http_response_code(422);
    echo json_encode(['errors' => $errors], JSON_UNESCAPED_UNICODE);
    exit;
}

$body = "الاسم: {$name}\nالبريد: {$email}\n\n{$message}";
$headers = "From: noreply@example.com\r\nReply-To: {$email}\r\nContent-Type: text/plain; charset=utf-8";
$sent = mail('owner@example.com', 'رسالة جديدة من الموقع', $body, $headers);

echo json_encode(['ok' => $sent], JSON_UNESCAPED_UNICODE);
