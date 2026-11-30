<?php

use App\Http\Middleware\ForceJson;
use App\Http\Middleware\Promotions;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Symfony\Component\HttpKernel\Exception\HttpException;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        // Laravel runs from public_html/api, so the "/api" part of the URL is already its base path.
        // An empty prefix makes https://tbhone.com/api/v1/... map to the routes "v1/..." (not /api/api/v1).
        apiPrefix: '',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->prepend(ForceJson::class);
        $middleware->alias(['promotions' => Promotions::class, 'role' => \App\Http\Middleware\EnsureRole::class]);
        $middleware->redirectGuestsTo(fn () => null);
        $middleware->trustProxies(at: env('TRUSTED_PROXIES') ? explode(',', env('TRUSTED_PROXIES')) : null);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(fn () => true);
        // New code uploaded before its database update: say so instead of "Server Error" (SQLSTATE 42S02 = table missing;
        // SQLite, used by the local tests, says "no such table").
        $exceptions->render(function (\Illuminate\Database\QueryException $e) {
            if (($e->errorInfo[0] ?? null) === '42S02' || str_contains($e->getMessage(), '42S02') || str_contains($e->getMessage(), 'no such table')) {
                return response()->json(['code' => 'feature_not_ready', 'message' => 'This part of TBH One is being set up. Please try again later.'], 503);
            }
            return null;
        });
        $exceptions->render(function (HttpException $e, Request $request) {
            $status = $e->getStatusCode();
            $msg = match ($status) {
                404 => 'Not found.',
                403 => $e->getMessage() ?: 'Forbidden.',
                405 => 'Method not allowed.',
                429 => 'Too many requests. Please wait and try again.',
                default => $e->getMessage() ?: 'Request failed.',
            };
            if ($status === 403 && str_contains($e->getMessage(), 'signature')) $msg = 'This link has expired or is invalid. Ask for a new one.';
            return response()->json(['message' => $msg], $status, $e->getHeaders());
        });
    })->create();
