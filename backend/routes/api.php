<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ContentController;
use App\Http\Controllers\Api\MeController;
use App\Http\Controllers\Api\OtpController;
use App\Http\Controllers\Api\PaymentsController;
use App\Http\Controllers\Api\Admin\ContentAdminController;
use App\Http\Controllers\Api\Admin\NationalStatsController;
use App\Http\Controllers\Api\Admin\ProjectsAdminController;
use App\Http\Controllers\Api\Admin\RolesAdminController;
use App\Http\Controllers\Api\ProjectsController;
use App\Http\Controllers\Api\PublicController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\TellOneController;
use App\Http\Controllers\Api\RoleApplicationController;
use App\Http\Controllers\Api\Staff\FinanceController;
use App\Http\Controllers\Api\Staff\SafeguardingController;
use App\Http\Controllers\Api\TwoFactorController;
use App\Http\Controllers\Api\VolunteerController;
use Illuminate\Support\Facades\Route;

/*
 * The app is served from https://tbhone.com/api/ (public_html/api/index.php), so Laravel sees paths below /api.
 * bootstrap/app.php sets apiPrefix to '' and every route here starts with v1/ => /api/v1/...
 */
Route::prefix('v1')->group(function () {
    Route::get('config', [PublicController::class, 'config']);
    Route::get('stats/members', [PublicController::class, 'members']);
    Route::get('stats/states', [PublicController::class, 'membersByState']);
    // Verify page: is this member ID a TBH One leader? (role and area only, never names)
    Route::get('verify/leader/{ref}', [PublicController::class, 'verifyLeader'])->middleware('throttle:verify');
    Route::get('geo/states', [PublicController::class, 'states']);
    Route::get('geo/states/{slug}/lgas', [PublicController::class, 'lgas']);

    // Public: report a concern (SH-10), projects (published only) and the transparency summary
    Route::get('reports/categories', [ReportController::class, 'categories']);
    Route::post('reports', [ReportController::class, 'store'])->middleware('throttle:report');
    // Public volunteer form (no account needed; stored here only, not sent to Zoho)
    Route::get('volunteers/options', [VolunteerController::class, 'options']);
    Route::post('volunteers', [VolunteerController::class, 'store'])->middleware('throttle:volunteer');

    Route::get('projects', [ProjectsController::class, 'index']);
    Route::get('projects/{slug}', [ProjectsController::class, 'show']);
    Route::get('transparency/summary', [ProjectsController::class, 'transparency']);
    // Online contributions (Paystack): start a checkout, check a payment, Paystack's signed webhook
    Route::post('projects/{slug}/pay', [PaymentsController::class, 'start'])->middleware('throttle:pay');
    Route::get('payments/{reference}', [PaymentsController::class, 'status'])->middleware('throttle:pay-status');
    Route::post('paystack/webhook', [PaymentsController::class, 'webhook']);
    // Public news and events (published only)
    Route::get('articles', [ContentController::class, 'articles']);
    Route::get('articles/{slug}', [ContentController::class, 'showArticle']);
    Route::get('events', [ContentController::class, 'events']);
    Route::get('events/{slug}', [ContentController::class, 'showEvent']);

    // Staff areas: role + second sign-in step checked by middleware('role:...')
    Route::middleware(['auth:sanctum', 'throttle:member'])->group(function () {
        Route::middleware('role:national,state-coordinator')->group(function () {
            Route::get('admin/role-applications', [RolesAdminController::class, 'applications']);
            Route::post('admin/role-applications/{id}/decide', [RolesAdminController::class, 'decide']);
        });
        Route::middleware('role:national')->group(function () {
            Route::get('admin/users', [RolesAdminController::class, 'users']);
            Route::post('admin/users/{id}/roles', [RolesAdminController::class, 'grant']);
            Route::post('admin/role-assignments/{id}/status', [RolesAdminController::class, 'setStatus']);
            Route::get('admin/projects', [ProjectsAdminController::class, 'index']);
            Route::post('admin/projects', [ProjectsAdminController::class, 'store']);
            Route::patch('admin/projects/{id}', [ProjectsAdminController::class, 'update']);
            Route::post('admin/projects/{id}/status', [ProjectsAdminController::class, 'setStatus']);
            Route::post('admin/projects/{id}/updates', [ProjectsAdminController::class, 'addUpdate']);
            Route::get('admin/stats/states', [NationalStatsController::class, 'states']);
            // Content & media
            Route::get('admin/articles', [ContentAdminController::class, 'articles']);
            Route::post('admin/articles', [ContentAdminController::class, 'storeArticle']);
            Route::post('admin/articles/import-starter', [ContentAdminController::class, 'importStarter']);
            Route::get('admin/articles/{id}', [ContentAdminController::class, 'article'])->whereNumber('id');
            Route::patch('admin/articles/{id}', [ContentAdminController::class, 'updateArticle'])->whereNumber('id');
            Route::post('admin/articles/{id}/status', [ContentAdminController::class, 'articleStatus'])->whereNumber('id');
            Route::get('admin/events', [ContentAdminController::class, 'events']);
            Route::post('admin/events', [ContentAdminController::class, 'storeEvent']);
            Route::get('admin/events/{id}', [ContentAdminController::class, 'event'])->whereNumber('id');
            Route::patch('admin/events/{id}', [ContentAdminController::class, 'updateEvent'])->whereNumber('id');
            Route::post('admin/events/{id}/status', [ContentAdminController::class, 'eventStatus'])->whereNumber('id');
        });
        Route::middleware('role:safeguarding')->prefix('safeguarding')->group(function () {
            Route::get('incidents', [SafeguardingController::class, 'index']);
            Route::get('incidents/{ref}', [SafeguardingController::class, 'show']);
            Route::post('incidents/{ref}/actions', [SafeguardingController::class, 'act']);
            Route::post('suspensions', [SafeguardingController::class, 'suspend']);
            Route::get('suspensions', [SafeguardingController::class, 'suspensions']);
            Route::get('contacts', [SafeguardingController::class, 'contacts']);
            Route::post('contacts', [SafeguardingController::class, 'addContact']);
            Route::delete('contacts/{id}', [SafeguardingController::class, 'deleteContact']);
            Route::get('metrics', [SafeguardingController::class, 'metrics']);
        });
        Route::middleware('role:finance')->prefix('finance')->group(function () {
            Route::get('contributions', [FinanceController::class, 'index']);
            Route::post('contributions', [FinanceController::class, 'store']);
            Route::post('contributions/{id}/decide', [FinanceController::class, 'decide']);
            Route::get('report', [FinanceController::class, 'report']);
        });
    });

    Route::prefix('auth')->group(function () {
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:register');
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:login');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:email');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:email');
        Route::get('email/verify/{id}/{hash}', [AuthController::class, 'verifyEmail'])->middleware(['signed', 'throttle:email'])->name('verification.verify');
        Route::post('request-otp', [OtpController::class, 'request']);
        Route::post('verify-otp', [OtpController::class, 'verify'])->middleware('throttle:otp-verify');

        Route::middleware('auth:sanctum')->group(function () {
            Route::post('2fa/send', [TwoFactorController::class, 'send']);
            Route::post('2fa/verify', [TwoFactorController::class, 'verify'])->middleware('throttle:otp-verify');
            Route::post('logout', [AuthController::class, 'logout']);
            Route::post('email/resend', [AuthController::class, 'resendVerification']);
        });
    });

    Route::middleware(['auth:sanctum', 'throttle:member'])->prefix('me')->group(function () {
        Route::get('/', [MeController::class, 'show']);
        Route::patch('/', [MeController::class, 'update']);
        Route::delete('/', [MeController::class, 'destroy']);
        Route::put('password', [MeController::class, 'password']);
        Route::get('consents', [MeController::class, 'consents']);
        Route::put('consents/{purpose}', [MeController::class, 'setConsent']);
        Route::get('dashboard', [MeController::class, 'dashboard']);
        Route::get('export', [MeController::class, 'export']);
        Route::get('role-applications', [RoleApplicationController::class, 'mine']);
        Route::post('role-applications', [RoleApplicationController::class, 'store']);
        Route::post('role-applications/{id}/withdraw', [RoleApplicationController::class, 'withdraw']);
        Route::get('tell-one', [TellOneController::class, 'index']);
        Route::post('tell-one', [TellOneController::class, 'store']);
        Route::delete('tell-one/{id}', [TellOneController::class, 'destroy'])->whereNumber('id');
    });

    // PRD NF-9: switched off until the DPO approves; there is no code path that imports contacts.
    Route::any('contacts/import', [PublicController::class, 'contactImportDisabled']);

    // Promotional features: refused after the campaign cut-off, otherwise "not built yet".
    Route::middleware('promotions')->group(function () {
        Route::any('giveaways/{any?}', [PublicController::class, 'notImplemented'])->where('any', '.*');
        Route::any('coupons/{any?}', [PublicController::class, 'notImplemented'])->where('any', '.*');
    });
    // Not built yet (later batches): shop, payouts, tasks, leaders.
    foreach (['shop', 'payouts', 'tasks', 'leaders'] as $area) {
        Route::any($area.'/{any?}', [PublicController::class, 'notImplemented'])->where('any', '.*');
    }
});

Route::fallback(fn () => response()->json(['message' => 'Not found.'], 404));
