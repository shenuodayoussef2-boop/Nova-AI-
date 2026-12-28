<?php
// تسجيل دخول آمن بـ PDO: prepared statements + password_verify + session
declare(strict_types=1);
session_start();

function db(): PDO {
    $dsn = 'mysql:host=localhost;dbname=app;charset=utf8mb4';
    return new PDO($dsn, 'user', 'pass', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
}

function login(string $email, string $password): bool {
    $stmt = db()->prepare('SELECT id, name, password_hash FROM users WHERE email = ? LIMIT 1');
    $stmt->execute([strtolower(trim($email))]);
    $user = $stmt->fetch();
    if (!$user || !password_verify($password, $user['password_hash'])) {
        return false;
    }
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['user_name'] = $user['name'];
    return true;
}

function require_login(): void {
    if (empty($_SESSION['user_id'])) {
        header('Location: /login.php');
        exit;
    }
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    header('Content-Type: application/json; charset=utf-8');
    $ok = login((string) ($_POST['email'] ?? ''), (string) ($_POST['password'] ?? ''));
    echo json_encode($ok ? ['ok' => true] : ['error' => 'البريد أو كلمة السر غلط'], JSON_UNESCAPED_UNICODE);
    exit;
}
