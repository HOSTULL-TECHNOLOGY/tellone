<?php

/*
 * TBH One API front controller.
 *
 * In the repository this file is backend/public/index.php. On the server it is uploaded to public_html/api/index.php,
 * and the Laravel app itself lives OUTSIDE the web root in /home/<user>/tbh-api/ (with vendor/, .env and storage/).
 * Only this file and .htaccess are inside public_html/api/.
 *
 * The app folder is found automatically for both DirectAdmin layouts:
 *   /home/<user>/domains/<domain>/public_html/api/index.php  -> /home/<user>/tbh-api
 *   /home/<user>/public_html/api/index.php                   -> /home/<user>/tbh-api
 * and for a local checkout (backend/public/index.php -> backend/). Set the TBH_API_PATH environment variable
 * to override it.
 */

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

/** Plain JSON error for problems that happen before Laravel can start. Never reveals server paths. */
// Plain PHP 7-compatible syntax up to the version check, so an old PHP still shows this message instead of a parse error.
function tbh_unavailable(string $code, string $message): void
{
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('Retry-After: 300');
    echo json_encode(['code' => $code, 'message' => $message]);
    exit;
}

// Laravel 12 needs PHP 8.2+. The server's default PHP is 7.4: choose 8.2 for this domain in DirectAdmin → PHP Settings.
if (PHP_VERSION_ID < 80200) {
    tbh_unavailable('php_version', 'TBH One is being set up. Please try again later.');
}

$base = null;
$candidates = array_filter([
    getenv('TBH_API_PATH') ?: null,
    dirname(__DIR__, 4).'/tbh-api', // /home/<user>/domains/<domain>/public_html/api
    dirname(__DIR__, 2).'/tbh-api', // /home/<user>/public_html/api
    dirname(__DIR__),               // local checkout: backend/public
]);
foreach ($candidates as $dir) {
    if (is_file($dir.'/bootstrap/app.php') && is_file($dir.'/vendor/autoload.php')) {
        $base = $dir;
        break;
    }
}
if ($base === null) {
    tbh_unavailable('app_missing', 'TBH One is being set up. Please try again later.');
}

// Maintenance mode (php artisan down)
if (file_exists($maintenance = $base.'/storage/framework/maintenance.php')) {
    require $maintenance;
}

require $base.'/vendor/autoload.php';

/** @var Application $app */
$app = require_once $base.'/bootstrap/app.php';

// public_path() is this folder (public_html/api), not tbh-api/public, which does not exist on the server.
$app->usePublicPath(__DIR__);

$app->handleRequest(Request::capture());
