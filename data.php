<?php
// === Shared Data Management System ===
// This file handles all data operations (CRUD) for the employee system
// Data is stored on the server, accessible from all network devices

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Configuration
$dataDir = __DIR__ . '/data';
$usersFile = $dataDir . '/users.json';
$tasksFile = $dataDir . '/tasks.json';
$certificatesFile = $dataDir . '/certificates.json';

// Ensure data directory exists
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0777, true);
}

// Helper functions
function ensureDataFiles() {
    global $usersFile, $tasksFile, $certificatesFile;
    
    // Default users data
    if (!file_exists($usersFile)) {
        $defaultUsers = [
            [
                'id' => 1,
                'username' => 'admin',
                'password' => '123',
                'name' => 'المدير العام',
                'role' => 'admin',
                'avatar' => 'https://ui-avatars.com/api/?name=Admin&background=0f172a&color=fff'
            ],
            [
                'id' => 2,
                'username' => 'supervisor',
                'password' => '123',
                'name' => 'مشرف القسم',
                'role' => 'supervisor',
                'supervisorId' => 1,
                'avatar' => 'https://ui-avatars.com/api/?name=Supervisor&background=d97706&color=fff'
            ],
            [
                'id' => 3,
                'username' => 'emp1',
                'password' => '123',
                'name' => 'أحمد محمد',
                'role' => 'employee',
                'supervisorId' => 2,
                'avatar' => 'https://ui-avatars.com/api/?name=Ahmed&background=random'
            ],
            [
                'id' => 4,
                'username' => 'emp2',
                'password' => '123',
                'name' => 'سارة علي',
                'role' => 'employee',
                'supervisorId' => 2,
                'avatar' => 'https://ui-avatars.com/api/?name=Sarah&background=random'
            ]
        ];
        file_put_contents($usersFile, json_encode($defaultUsers, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
        chmod($usersFile, 0666);
    }
    
    if (!file_exists($tasksFile)) {
        file_put_contents($tasksFile, json_encode([], JSON_PRETTY_PRINT));
        chmod($tasksFile, 0666);
    }
    
    if (!file_exists($certificatesFile)) {
        file_put_contents($certificatesFile, json_encode([], JSON_PRETTY_PRINT));
        chmod($certificatesFile, 0666);
    }
}

function readJsonFile($filepath) {
    if (!file_exists($filepath)) {
        return [];
    }
    $content = file_get_contents($filepath);
    return json_decode($content, true) ?? [];
}

function writeJsonFile($filepath, $data) {
    $json = json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if (file_put_contents($filepath, $json) === false) {
        throw new Exception('فشل الكتابة إلى الملف');
    }
    chmod($filepath, 0666);
}

// Ensure files exist
ensureDataFiles();

// Route handling
$action = $_GET['action'] ?? '';
$type = $_GET['type'] ?? ''; // 'users', 'tasks', 'certificates'

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        
        // Load all data
        if ($action === 'load-all') {
            $users = readJsonFile($usersFile);
            $tasks = readJsonFile($tasksFile);
            $certificates = readJsonFile($certificatesFile);
            
            // Ensure we return arrays, not null
            $users = is_array($users) ? $users : [];
            $tasks = is_array($tasks) ? $tasks : [];
            $certificates = is_array($certificates) ? $certificates : [];
            
            http_response_code(200);
            echo json_encode([
                'success' => true,
                'data' => [
                    'users' => $users,
                    'tasks' => $tasks,
                    'certificates' => $certificates
                ],
                'timestamp' => date('Y-m-d H:i:s')
            ], JSON_UNESCAPED_UNICODE);
        }
        // Load specific type
        else if ($action === 'load' && $type) {
            $files = [
                'users' => $usersFile,
                'tasks' => $tasksFile,
                'certificates' => $certificatesFile
            ];
            
            if (!isset($files[$type])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'نوع البيانات غير صحيح']);
                exit;
            }
            
            $data = readJsonFile($files[$type]);
            echo json_encode(['success' => true, 'data' => $data]);
        }
        else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'إجراء غير معروف']);
        }
    }
    
    else if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $input = json_decode(file_get_contents('php://input'), true);
        
        if ($action === 'save' && $type) {
            $files = [
                'users' => $usersFile,
                'tasks' => $tasksFile,
                'certificates' => $certificatesFile
            ];
            
            if (!isset($files[$type])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'نوع البيانات غير صحيح']);
                exit;
            }
            
            if (!isset($input['data'])) {
                http_response_code(400);
                echo json_encode(['success' => false, 'error' => 'البيانات مفقودة']);
                exit;
            }
            
            writeJsonFile($files[$type], $input['data']);
            
            echo json_encode([
                'success' => true,
                'message' => 'تم حفظ البيانات بنجاح',
                'timestamp' => date('Y-m-d H:i:s')
            ]);
        }
        else {
            http_response_code(400);
            echo json_encode(['success' => false, 'error' => 'إجراء غير معروف']);
        }
    }
    
    else {
        http_response_code(405);
        echo json_encode(['success' => false, 'error' => 'طريقة الطلب غير مدعومة']);
    }
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ]);
}
?>
