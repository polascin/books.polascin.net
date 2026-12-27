<?php

// Block direct web access — this script must only run from CLI.
if (php_sapi_name() !== 'cli') {
    http_response_code(403);
    exit('Forbidden');
}

require_once __DIR__ . '/includes/functions.php';

echo "Connecting to database...\n";
$pdo = getDbConnection();

if (!$pdo) {
    fwrite(STDERR, "Failed to connect to the database. Check the connection settings.\n");
    exit(1);
}

$locked = false;
$exitCode = 0;
try {
    // Serialize schema checks and initial seeding for this database.
    $lock = $pdo->query("SELECT GET_LOCK(SHA2(CONCAT(DATABASE(), ':books-setup'), 256), 10)");
    $locked = (int)$lock->fetchColumn() === 1;
    if (!$locked) {
        throw new RuntimeException('Could not acquire the database setup lock.');
    }

    $pdo->exec("
        CREATE TABLE IF NOT EXISTS books (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            author VARCHAR(255) NOT NULL,
            year INT,
            isbn VARCHAR(20),
            description TEXT,
            cover_image VARCHAR(255),
            url VARCHAR(512),
            web_url VARCHAR(512),
            language VARCHAR(50),
            category VARCHAR(100)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    ");
    echo "Table 'books' created or verified successfully.\n";

    // Add url column for existing installations created before this field existed.
    $urlColumnCheck = $pdo->query("SHOW COLUMNS FROM books LIKE 'url'");
    if (!$urlColumnCheck->fetch()) {
        $pdo->exec("ALTER TABLE books ADD COLUMN url VARCHAR(512) NULL AFTER cover_image");
        echo "Added missing 'url' column to 'books' table.\n";
    }

    $webUrlColumnCheck = $pdo->query("SHOW COLUMNS FROM books LIKE 'web_url'");
    if (!$webUrlColumnCheck->fetch()) {
        $pdo->exec("ALTER TABLE books ADD COLUMN web_url VARCHAR(512) NULL AFTER url");
        echo "Added missing 'web_url' column to 'books' table.\n";
    }

    $count = (int)$pdo->query("SELECT COUNT(*) FROM books")->fetchColumn();
    if ($count !== 0) {
        echo "Table 'books' already contains $count records. Skipping JSON seeding.\n";
    } else {
        // CREATE TABLE IF NOT EXISTS leaves the engine of legacy tables intact.
        $engine = $pdo->query("SELECT ENGINE FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'books'")->fetchColumn();
        if ($engine !== 'InnoDB') {
            throw new RuntimeException('An empty catalog must use InnoDB before seeding.');
        }
        $json = @file_get_contents(__DIR__ . '/data/books.json');
        if ($json === false) {
            throw new RuntimeException('Could not read the catalog seed file.');
        }
        $books = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
        if (!is_array($books) || !array_is_list($books) || $books === []) {
            throw new RuntimeException('Expected a nonempty list in the catalog seed file.');
        }

        // The legacy cover column cannot store the long SVG data URIs.
        // Leave those covers empty instead of storing broken, truncated URIs.
        $coverColumn = $pdo->query("SHOW COLUMNS FROM books WHERE Field = 'cover_image'")->fetch();
        $coverLimit = preg_match('/^varchar\((\d+)\)$/i', (string)($coverColumn['Type'] ?? ''), $matches)
            ? (int)$matches[1] : null;
        $pdo->exec("SET SESSION sql_mode = CONCAT_WS(',', NULLIF(@@SESSION.sql_mode, ''), 'STRICT_ALL_TABLES')");
        $insert = $pdo->prepare("
            INSERT INTO books (title, author, year, isbn, description, cover_image, url, web_url, language, category)
            VALUES (:title, :author, :year, :isbn, :description, :cover_image, :url, :web_url, :language, :category)
        ");

        $omittedCovers = 0;
        $pdo->beginTransaction();
        foreach ($books as $book) {
            if (!is_array($book) || !is_string($book['title'] ?? null) || trim($book['title']) === ''
                || !is_string($book['author'] ?? null) || trim($book['author']) === '') {
                throw new RuntimeException('A seed record has a missing title or author.');
            }
            $cover = $book['cover_image'] ?? '';
            if ($coverLimit !== null && preg_match('/^.{0,' . $coverLimit . '}$/usD', $cover) !== 1) {
                $omittedCovers++;
                $cover = '';
            }
            $insert->execute([
                ':title' => $book['title'],
                ':author' => $book['author'],
                ':year' => ($book['year'] ?? '') === '' ? null : (int)$book['year'],
                ':isbn' => $book['isbn'] ?? '',
                ':description' => $book['description'] ?? '',
                ':cover_image' => $cover,
                ':url' => $book['url'] ?? '',
                ':web_url' => $book['web_url'] ?? '',
                ':language' => $book['language'] ?? '',
                ':category' => $book['category'] ?? '',
            ]);
        }
        $pdo->commit();
        echo 'Successfully seeded database with ' . count($books) . " books from books.json.\n";
        if ($omittedCovers > 0) {
            echo "Omitted $omittedCovers covers that exceed the database column width.\n";
        }
    }
} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }
    error_log('setup_db.php failed (' . get_class($e) . ', code ' . $e->getCode() . ')');
    fwrite(STDERR, "Setup failed. Check the catalog seed file and database logs.\n");
    $exitCode = 1;
}

// The CLI connection closes here and releases the setup lock.
exit($exitCode);
