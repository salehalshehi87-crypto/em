<?php
// === File Upload Handler for Certificates ===
// Place this file in the same directory as your HTML/JS files
// Make sure the 'certificates' folder exists and is writable

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Configuration
$uploadDir = __DIR__ . '/certificates/';
$maxFileSize = 5 * 1024 * 1024; // 5MB
$allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
$allowedMimes = ['application/pdf', 'image/jpeg', 'image/png'];

// Check if upload directory exists, if not create it
if (!is_dir($uploadDir)) {
    if (!mkdir($uploadDir, 0777, true)) {
        echo json_encode(['success' => false, 'error' => 'فشل إنشاء مجلد الشهادات']);
        http_response_code(500);
        exit;
    }
}

// Check if directory is writable
if (!is_writable($uploadDir)) {
    chmod($uploadDir, 0777);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    
    // Handle file upload
    if (isset($_FILES['certFile'])) {
        $file = $_FILES['certFile'];
        
        // Validation
        if ($file['error'] !== UPLOAD_ERR_OK) {
            $errors = [
                UPLOAD_ERR_INI_SIZE => 'الملف أكبر من الحد المسموح به على الخادم',
                UPLOAD_ERR_FORM_SIZE => 'الملف أكبر من الحد المسموح به في النموذج',
                UPLOAD_ERR_PARTIAL => 'تم رفع الملف بشكل جزئي فقط',
                UPLOAD_ERR_NO_FILE => 'لم يتم رفع ملف',
                UPLOAD_ERR_NO_TMP_DIR => 'مجلد مؤقت مفقود',
                UPLOAD_ERR_CANT_WRITE => 'فشل الكتابة على القرص',
                UPLOAD_ERR_EXTENSION => 'امتداد ملف غير مسموح به'
            ];
            $errorMsg = $errors[$file['error']] ?? 'حدث خطأ غير معروف';
            echo json_encode(['success' => false, 'error' => $errorMsg]);
            http_response_code(400);
            exit;
        }
        
        // Check file size
        if ($file['size'] > $maxFileSize) {
            echo json_encode(['success' => false, 'error' => 'حجم الملف يتجاوز 5MB']);
            http_response_code(400);
            exit;
        }
        
        // Check file extension
        $ext = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        if (!in_array($ext, $allowedExtensions)) {
            echo json_encode(['success' => false, 'error' => 'نوع الملف غير مدعوم. استخدم PDF أو صور']);
            http_response_code(400);
            exit;
        }
        
        // Check MIME type
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mime = finfo_file($finfo, $file['tmp_name']);
        finfo_close($finfo);
        
        if (!in_array($mime, $allowedMimes)) {
            echo json_encode(['success' => false, 'error' => 'نوع الملف غير صحيح']);
            http_response_code(400);
            exit;
        }
        
        // Generate unique filename
        $timestamp = time();
        $randomStr = bin2hex(random_bytes(4));
        $newFilename = $timestamp . '_' . $randomStr . '.' . $ext;
        $uploadPath = $uploadDir . $newFilename;
        
        // Move uploaded file
        if (move_uploaded_file($file['tmp_name'], $uploadPath)) {
            // Make file readable
            chmod($uploadPath, 0644);
            
            echo json_encode([
                'success' => true,
                'filename' => $newFilename,
                'originalName' => $file['name'],
                'size' => $file['size'],
                'message' => 'تم رفع الملف بنجاح'
            ]);
            http_response_code(200);
        } else {
            echo json_encode(['success' => false, 'error' => 'فشل نقل الملف المرفوع']);
            http_response_code(500);
        }
        
    } else {
        echo json_encode(['success' => false, 'error' => 'لم يتم العثور على ملف في الطلب']);
        http_response_code(400);
    }
    
    exit;
}

// Handle file deletion (optional)
if ($_SERVER['REQUEST_METHOD'] === 'DELETE') {
    $input = json_decode(file_get_contents('php://input'), true);
    
    if (isset($input['filename'])) {
        $filename = basename($input['filename']); // Safety: only allow filename, not paths
        $filePath = $uploadDir . $filename;
        
        // Check if file exists and is in upload directory
        if (file_exists($filePath) && strpos(realpath($filePath), realpath($uploadDir)) === 0) {
            if (unlink($filePath)) {
                echo json_encode(['success' => true, 'message' => 'تم حذف الملف']);
                http_response_code(200);
            } else {
                echo json_encode(['success' => false, 'error' => 'فشل حذف الملف']);
                http_response_code(500);
            }
        } else {
            echo json_encode(['success' => false, 'error' => 'الملف غير موجود']);
            http_response_code(404);
        }
    } else {
        echo json_encode(['success' => false, 'error' => 'اسم الملف مفقود']);
        http_response_code(400);
    }
    
    exit;
}

// Handle file listing (optional)
if ($_SERVER['REQUEST_METHOD'] === 'GET' && isset($_GET['action']) && $_GET['action'] === 'list') {
    if (is_dir($uploadDir)) {
        $files = array_diff(scandir($uploadDir), ['.', '..']);
        $fileList = [];
        
        foreach ($files as $file) {
            $filePath = $uploadDir . $file;
            if (is_file($filePath)) {
                $fileList[] = [
                    'name' => $file,
                    'size' => filesize($filePath),
                    'time' => filemtime($filePath),
                    'url' => 'certificates/' . $file
                ];
            }
        }
        
        echo json_encode(['success' => true, 'files' => $fileList]);
        http_response_code(200);
    } else {
        echo json_encode(['success' => false, 'error' => 'مجلد الشهادات غير موجود']);
        http_response_code(404);
    }
    
    exit;
}

?>
